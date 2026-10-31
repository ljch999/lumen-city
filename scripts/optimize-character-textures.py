"""Reduce embedded character textures without changing geometry or rig data.

Run with Python 3 and Pillow from any directory. Existing JPEGs and PNGs at
their target dimensions are retained, so repeated runs do not recompress them.
"""
from copy import deepcopy
from io import BytesIO
import json
from pathlib import Path
import struct
import tempfile

from PIL import Image

CHARACTERS = Path(__file__).resolve().parents[1] / 'public/city-assets/characters'
COMPONENTS = {5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2),
              5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}
WIDTHS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def referenced(items, index, context):
    require(type(index) is int and 0 <= index < len(items), f'{context}: invalid index {index}')
    return items[index]


def view_bytes(doc, binary, index):
    view = referenced(doc['bufferViews'], index, 'bufferView')
    start = view.get('byteOffset', 0)
    return binary[start:start + view['byteLength']]


def accessor_values(doc, binary, index):
    accessor = referenced(doc['accessors'], index, 'accessor')
    view = doc['bufferViews'][accessor['bufferView']]
    code, size = COMPONENTS[accessor['componentType']]
    width = WIDTHS[accessor['type']]
    stride = view.get('byteStride', size * width)
    start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
    for row in range(accessor['count']):
        yield struct.unpack_from('<' + code * width, binary, start + row * stride)


def validate(doc, binary):
    require(doc['asset']['version'] == '2.0', 'Expected glTF 2.0')
    require(len(doc['buffers']) == 1 and 'uri' not in doc['buffers'][0], 'Expected one embedded buffer')
    size = doc['buffers'][0]['byteLength']
    require(0 <= len(binary) - size <= 3, 'BIN chunk size differs from buffer declaration')
    require(not doc.get('extensionsUsed'), 'Extended GLBs need an extension-aware optimizer')
    for view in doc['bufferViews']:
        start, length = view.get('byteOffset', 0), view['byteLength']
        require(view['buffer'] == 0 and start >= 0 and start % 4 == 0
                and length > 0 and start + length <= size, 'Invalid bufferView range/alignment')
    image_views = set()
    for entry in doc['images']:
        require('uri' not in entry, 'External images are not supported')
        data = view_bytes(doc, binary, entry['bufferView'])
        require(entry['bufferView'] not in image_views, 'Shared image bufferViews are not supported')
        image_views.add(entry['bufferView'])
        with Image.open(BytesIO(data)) as image:
            require(entry['mimeType'] == {'PNG': 'image/png', 'JPEG': 'image/jpeg'}[image.format],
                    'Image MIME does not match its payload')
            image.verify()
    for accessor in doc['accessors']:
        require('sparse' not in accessor, 'Sparse accessors require separate validation')
        view = referenced(doc['bufferViews'], accessor['bufferView'], 'accessor bufferView')
        require(accessor['bufferView'] not in image_views, 'Accessor overlaps an image bufferView')
        require(accessor['componentType'] in COMPONENTS and accessor['type'] in WIDTHS,
                'Unsupported accessor layout')
        component_size = COMPONENTS[accessor['componentType']][1]
        element_size = component_size * WIDTHS[accessor['type']]
        start, count = accessor.get('byteOffset', 0), accessor['count']
        stride = view.get('byteStride', element_size)
        require(start >= 0 and count > 0 and start % component_size == 0
                and stride >= element_size and stride % component_size == 0
                and start + (count - 1) * stride + element_size <= view['byteLength'],
                'Accessor exceeds its bufferView or has invalid alignment')
    for texture in doc['textures']:
        referenced(doc['images'], texture['source'], 'texture source')
        if 'sampler' in texture:
            referenced(doc['samplers'], texture['sampler'], 'texture sampler')
    for material in doc['materials']:
        texture_fields = [material.get(key) for key in ('normalTexture', 'occlusionTexture', 'emissiveTexture')]
        texture_fields += [material.get('pbrMetallicRoughness', {}).get(key)
                           for key in ('baseColorTexture', 'metallicRoughnessTexture')]
        for field in texture_fields:
            if field is not None:
                referenced(doc['textures'], field['index'], 'material texture')
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            position = referenced(doc['accessors'], primitive['attributes']['POSITION'], 'position')
            for index in primitive['attributes'].values():
                require(referenced(doc['accessors'], index, 'attribute')['count'] == position['count'],
                        'Vertex attribute counts differ')
            indices = referenced(doc['accessors'], primitive['indices'], 'primitive indices')
            require(indices['type'] == 'SCALAR' and indices['componentType'] in (5121, 5123, 5125),
                    'Invalid vertex index accessor')
            require(all(value[0] < position['count'] for value in accessor_values(doc, binary, primitive['indices'])),
                    'Vertex index exceeds the primitive vertex count')
            referenced(doc['materials'], primitive['material'], 'primitive material')
    for node in doc['nodes']:
        for child in node.get('children', []):
            referenced(doc['nodes'], child, 'node child')
        if 'mesh' in node:
            referenced(doc['meshes'], node['mesh'], 'node mesh')
        if 'skin' in node:
            skin = referenced(doc['skins'], node['skin'], 'node skin')
            for primitive in doc['meshes'][node['mesh']]['primitives']:
                for key, index in primitive['attributes'].items():
                    if key.startswith('JOINTS_'):
                        require(all(max(row) < len(skin['joints']) for row in accessor_values(doc, binary, index)),
                                'Joint index exceeds the skin joint count')
    for skin in doc['skins']:
        for joint in skin['joints']:
            referenced(doc['nodes'], joint, 'skin joint')
        if 'inverseBindMatrices' in skin:
            bind = referenced(doc['accessors'], skin['inverseBindMatrices'], 'inverse bind matrices')
            require(bind['type'] == 'MAT4' and bind['count'] == len(skin['joints']), 'Invalid inverse bind matrices')
    referenced(doc['scenes'], doc['scene'], 'default scene')
    for scene in doc['scenes']:
        for node in scene['nodes']:
            referenced(doc['nodes'], node, 'scene node')


def unpack(data):
    require(len(data) >= 28, 'Truncated GLB')
    magic, version, size = struct.unpack_from('<4sII', data)
    require((magic, version, size) == (b'glTF', 2, len(data)), 'Invalid GLB header')
    json_size, kind = struct.unpack_from('<I4s', data, 12)
    require(kind == b'JSON' and json_size % 4 == 0 and 28 + json_size <= size, 'Invalid JSON chunk')
    doc = json.loads(data[20:20 + json_size])
    bin_size, kind = struct.unpack_from('<I4s', data, 20 + json_size)
    require(kind == b'BIN\0' and bin_size % 4 == 0 and 28 + json_size + bin_size == size,
            'Invalid BIN chunk or unexpected extra chunks')
    binary = data[28 + json_size:]
    validate(doc, binary)
    return doc, binary


def optimize_image(payload, entry, hero, normal):
    with Image.open(BytesIO(payload)) as source:
        has_alpha = 'A' in source.getbands() or 'transparency' in source.info
        alpha = has_alpha and source.convert('RGBA').getchannel('A').getextrema() != (255, 255)
        name = entry.get('name', '').lower()
        limit = 1024 if normal or (hero and not alpha) else 512 if not alpha else 256
        if hero and alpha and 'eye' not in name and 'brow' not in name:
            limit = 512
        target_format = 'PNG' if normal or alpha else 'JPEG'
        if max(source.size) <= limit and source.format == target_format:
            return payload, entry['mimeType'], list(source.size)
        image = source.convert('RGBA' if alpha else 'RGB')
        image.thumbnail((limit, limit), Image.Resampling.LANCZOS)
        output = BytesIO()
        options = {'optimize': True} if target_format == 'PNG' else {'quality': 90, 'subsampling': 0, 'optimize': True}
        image.save(output, format=target_format, **options)
        return output.getvalue(), 'image/png' if target_format == 'PNG' else 'image/jpeg', list(image.size)


def verify_preserved(before, old_binary, after, new_binary):
    normalized = deepcopy(after)
    normalized['buffers'][0]['byteLength'] = before['buffers'][0]['byteLength']
    normalized['bufferViews'] = before['bufferViews']
    normalized['images'] = before['images']
    require(normalized == before, 'GLB scene, material, mesh, skin or accessor semantics changed')
    require(len(after['bufferViews']) == len(before['bufferViews']), 'BufferView count changed')
    image_views = {image['bufferView'] for image in before['images']}
    for index, old_view in enumerate(before['bufferViews']):
        view = deepcopy(after['bufferViews'][index])
        view['byteLength'] = old_view['byteLength']
        if 'byteOffset' in old_view:
            view['byteOffset'] = old_view['byteOffset']
        else:
            view.pop('byteOffset', None)
        require(view == old_view, 'Unexpected bufferView metadata change')
        if index not in image_views:
            require(view_bytes(before, old_binary, index) == view_bytes(after, new_binary, index),
                    f'Non-image bufferView {index} bytes changed')
    for old, new in zip(before['images'], after['images'], strict=True):
        normalized_image = {**new, 'mimeType': old['mimeType']}
        require(normalized_image == old, 'Image metadata other than MIME changed')
    return len(before['bufferViews']) - len(image_views)


def optimize(path):
    original = path.read_bytes()
    before, old_binary = unpack(original)
    after = deepcopy(before)
    normals = {before['textures'][material['normalTexture']['index']]['source']
               for material in before['materials'] if 'normalTexture' in material}
    replacements, pictures = {}, []
    for index, entry in enumerate(after['images']):
        payload, mime, dimensions = optimize_image(view_bytes(before, old_binary, entry['bufferView']),
                                                    entry, path.stem == 'city-explorer', index in normals)
        replacements[entry['bufferView']] = payload
        entry['mimeType'] = mime
        pictures.append({'name': entry.get('name', ''), 'size': dimensions, 'mime': mime, 'bytes': len(payload)})
    binary = bytearray()
    for index, view in enumerate(after['bufferViews']):
        binary.extend(b'\0' * (-len(binary) % 4))
        payload = replacements[index] if index in replacements else view_bytes(before, old_binary, index)
        view.update(byteOffset=len(binary), byteLength=len(payload))
        binary.extend(payload)
    after['buffers'][0]['byteLength'] = len(binary)
    binary.extend(b'\0' * (-len(binary) % 4))
    text = json.dumps(after, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    text += b' ' * (-len(text) % 4)
    result = (struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(binary))
              + struct.pack('<I4s', len(text), b'JSON') + text
              + struct.pack('<I4s', len(binary), b'BIN\0') + binary)
    checked, checked_binary = unpack(result)
    preserved = verify_preserved(before, old_binary, checked, checked_binary)
    report = {'file': path.name, 'before_bytes': len(original), 'after_bytes': len(result),
              'non_image_views_identical': preserved, 'images': pictures}
    return result, report


def main():
    paths = sorted(CHARACTERS.glob('*.glb'))
    require(paths, f'No character GLBs found at {CHARACTERS}')
    prepared = [(path, *optimize(path)) for path in paths]
    for path, result, report in prepared:
        if path.read_bytes() != result:
            with tempfile.NamedTemporaryFile(dir=path.parent, suffix='.glb.tmp', delete=False) as output:
                temporary = Path(output.name)
                output.write(result)
            temporary.replace(path)
        require(path.read_bytes() == result, f'{path.name}: saved bytes differ from validated bytes')
        print(json.dumps(report), flush=True)
    print(json.dumps({'total_before_bytes': sum(report['before_bytes'] for _, _, report in prepared),
                      'total_after_bytes': sum(report['after_bytes'] for _, _, report in prepared)}))


if __name__ == '__main__':
    main()
