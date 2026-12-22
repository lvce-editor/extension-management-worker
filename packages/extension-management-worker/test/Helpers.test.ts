import { expect, test } from '@jest/globals'
import { PlatformType } from '@lvce-editor/constants'
import { getExtensionHostSubWorkerUrl } from '../src/parts/ExtensionHostSubWorkerUrl/ExtensionHostSubWorkerUrl.ts'
import { getExtensionAbsolutePath } from '../src/parts/GetExtensionAbsolutePath/GetExtensionAbsolutePath.ts'
import { getExtensionId } from '../src/parts/GetExtensionId/GetExtensionId.ts'
import { getLanguagesFromExtension } from '../src/parts/GetLanguagesFromExtension/GetLanguagesFromExtension.ts'
import { getUrlPrefix } from '../src/parts/GetUrlPrefix/GetUrlPrefix.ts'

test('getUrlPrefix returns remote-aware extension prefixes', () => {
  expect(getUrlPrefix(PlatformType.Electron, 'https://example.com/extension')).toBe('https://example.com/extension')
  expect(getUrlPrefix(PlatformType.Web, 'extensions/sample')).toBe('extensions/sample')
  expect(getUrlPrefix(PlatformType.Electron, '/extensions/sample')).toBe('/remote/extensions/sample')
  expect(getUrlPrefix(PlatformType.Electron, 'extensions/sample')).toBe('/remote/extensions/sample')
})

test('getUrlPrefix normalizes Windows extension paths', () => {
  expect(getUrlPrefix(PlatformType.Electron, String.raw`C:\Program Files\LVCE\extensions\sample`)).toBe(
    '/remote/C:/Program Files/LVCE/extensions/sample',
  )
})

test('getUrlPrefix normalizes Windows file urls', () => {
  expect(getUrlPrefix(PlatformType.Electron, 'file:///C:/Program Files/LVCE/extensions/sample')).toBe(
    '/remote/C:/Program Files/LVCE/extensions/sample',
  )
})

test('getExtensionHostSubWorkerUrl resolves source and bundled worker layouts', () => {
  expect(
    getExtensionHostSubWorkerUrl(
      'https://example.com/packages/extension-management-worker/src/parts/ExtensionHostSubWorkerUrl/ExtensionHostSubWorkerUrl.js',
    ),
  ).toBe('https://example.com/packages/extension-host-sub-worker/src/extensionHostSubWorkerMain.js')
  expect(getExtensionHostSubWorkerUrl('https://example.com/app/packages/extension-management-worker/dist/extensionManagementWorkerMain.js')).toBe(
    'https://example.com/app/packages/extension-host-sub-worker/dist/extensionHostSubWorkerMain.js',
  )
})

test('getLanguagesFromExtension preserves remote web extension tokenizer urls', () => {
  const extension = {
    id: 'sample.extension',
    languages: [
      {
        id: 'mock',
        tokenize: 'src/tokenizeMock.js',
      },
    ],
    path: 'https://example.com/extension',
  }

  expect(getLanguagesFromExtension(extension, PlatformType.Electron)).toStrictEqual([
    {
      extensionPath: 'https://example.com/extension',
      id: 'mock',
      tokenize: 'https://example.com/extension/src/tokenizeMock.js',
    },
  ])
})

test('getLanguagesFromExtension uses commit-scoped urls for packaged builtin tokenizers', () => {
  const extension = {
    id: 'builtin.language-basics-json',
    languages: [
      {
        id: 'json',
        tokenize: 'src/tokenizeJson.js',
      },
    ],
    path: '/usr/lib/lvce/resources/app/static/e2b6056/extensions/builtin.language-basics-json',
  }

  expect(getLanguagesFromExtension(extension, PlatformType.Remote)).toStrictEqual([
    {
      extensionPath: extension.path,
      id: 'json',
      tokenize: '/e2b6056/extensions/builtin.language-basics-json/src/tokenizeJson.js',
    },
  ])
})

test('getLanguagesFromExtension keeps installed extension tokenizer urls remote-aware', () => {
  const extension = {
    id: 'sample.extension',
    languages: [{ id: 'sample', tokenize: 'src/tokenize.js' }],
    path: '/home/user/.local/share/lvce/extensions/sample.extension',
  }

  expect(getLanguagesFromExtension(extension, PlatformType.Remote)).toStrictEqual([
    {
      extensionPath: extension.path,
      id: 'sample',
      tokenize: '/remote/home/user/.local/share/lvce/extensions/sample.extension/src/tokenize.js',
    },
  ])
})

test('getLanguagesFromExtension handles missing and malformed language contributions', () => {
  expect(getLanguagesFromExtension(undefined, PlatformType.Web)).toStrictEqual([])
  expect(getLanguagesFromExtension({}, PlatformType.Web)).toStrictEqual([])
  expect(
    getLanguagesFromExtension(
      {
        languages: [{ id: 'plain' }],
        path: '/extensions/sample',
      },
      PlatformType.Web,
    ),
  ).toStrictEqual([{ id: 'plain' }])
})

test('getLanguagesFromExtension rejects non-string tokenizer paths', () => {
  const { warn } = console
  const warnings: string[] = []
  console.warn = (message: string): void => {
    warnings.push(message)
  }
  try {
    expect(
      getLanguagesFromExtension(
        {
          languages: [{ id: 'mock', tokenize: true }],
          path: '/extensions/sample',
        },
        PlatformType.Web,
      ),
    ).toStrictEqual([
      {
        extensionPath: '/extensions/sample',
        id: 'mock',
        tokenize: '',
      },
    ])
    expect(warnings).toStrictEqual(['[info] mock: language.tokenize must be of type string but was of type boolean'])
  } finally {
    console.warn = warn
  }
})

test('getLanguagesFromExtension resolves web tokenizer paths without a remote prefix', () => {
  expect(
    getLanguagesFromExtension(
      {
        languages: [{ id: 'mock', tokenize: 'tokenize.js' }],
        path: '/extensions/sample',
      },
      PlatformType.Web,
    ),
  ).toStrictEqual([
    {
      extensionPath: '/extensions/sample',
      id: 'mock',
      tokenize: '/extensions/sample/tokenize.js',
    },
  ])
})

test('getExtensionId infers ids from extension metadata', () => {
  expect(getExtensionId({ id: 'sample.extension', path: '/extensions/other' })).toBe('sample.extension')
  expect(getExtensionId({ path: '/extensions/sample.extension' })).toBe('sample.extension')
  expect(getExtensionId(undefined)).toBe('<unknown>')
})

test('getExtensionAbsolutePath resolves extension resource paths', () => {
  expect(
    getExtensionAbsolutePath('sample.extension', false, false, 'https://example.com/extension', 'main.js', 'https://origin.test', 0, '/assets'),
  ).toBe('https://example.com/extension/main.js')
  expect(
    getExtensionAbsolutePath('sample.extension', false, false, 'https://example.com/extension/', 'main.js', 'https://origin.test', 0, '/assets'),
  ).toBe('https://example.com/extension/main.js')
  expect(getExtensionAbsolutePath('sample.extension', true, false, 'extensions/sample', 'main.js', 'https://origin.test', 0, '/assets')).toBe(
    '/extensions/sample/main.js',
  )
  expect(
    getExtensionAbsolutePath('sample.extension', false, false, 'extensions/sample', 'main.js', 'https://origin.test', PlatformType.Web, '/assets'),
  ).toBe('/extensions/sample/main.js')
  expect(getExtensionAbsolutePath('sample.extension', false, true, '/extensions/sample', 'main.js', 'https://origin.test', 0, '/assets')).toBe(
    '/assets/extensions/sample/main.js',
  )
  expect(getExtensionAbsolutePath('sample.extension', false, false, '/extensions/sample', 'main.js', 'https://origin.test', 0, '/assets')).toBe(
    'https://origin.test/remote/extensions/sample/main.js',
  )
})

test('getExtensionAbsolutePath resolves Windows file urls for local extensions', () => {
  expect(
    getExtensionAbsolutePath(
      'sample.extension',
      false,
      false,
      'file:///C:/Program Files/LVCE/extensions/sample',
      'main.js',
      'https://origin.test',
      PlatformType.Electron,
      '/assets',
    ),
  ).toBe('https://origin.test/remote/C:/Program%20Files/LVCE/extensions/sample/main.js')
})

test('web language contributions preserve generated tokenizer module URLs', () => {
  const tokenize = 'blob:https://example.com/tokenizer'
  expect(getLanguagesFromExtension({ languages: [{ id: 'sprout', tokenize }], path: 'https://example.com/sample' }, PlatformType.Web)).toStrictEqual([
    { extensionPath: 'https://example.com/sample', id: 'sprout', tokenize },
  ])
})
