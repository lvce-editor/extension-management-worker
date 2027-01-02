import { expect, test } from '@jest/globals'
import { PlatformType } from '@lvce-editor/constants'
import { toView } from '../src/parts/ToView/ToView.ts'

test('toView converts manifest view metadata', () => {
  const eventListeners = [
    {
      name: 'handleClick',
      params: ['event'],
    },
  ]
  expect(
    toView(
      {
        id: 'sample.extension',
        path: '/extensions/sample',
        views: [],
      },
      {
        css: 'media/view.css',
        eventListeners,
        icon: 'symbol-files',
        id: 'sample.views.files',
        kind: 'virtualDom',
        preferredLocation: 'preview',
        selector: ['.txt', 1 as unknown as string],
        showSideBarHeader: false,
        title: 'Manifest title',
        type: 'preview',
      },
      '',
      PlatformType.Remote,
    ),
  ).toStrictEqual({
    css: 'http://localhost/remote/extensions/sample/media/view.css',
    eventListeners,
    extensionId: 'sample.extension',
    icon: 'symbol-files',
    id: 'sample.views.files',
    iframe: undefined,
    kind: 'virtualDom',
    placement: 'any',
    preferredLocation: 'preview',
    selector: ['.txt'],
    showSideBarHeader: false,
    title: 'Manifest title',
    type: 'preview',
  })
})

test('toView preserves the secondary preview location', () => {
  const result = toView(
    {
      id: 'sample.extension',
      path: '/extensions/sample',
      views: [],
    },
    {
      id: 'sample.views.chat',
      preferredLocation: 'secondaryPreview',
    },
    '',
    PlatformType.Remote,
  )

  expect(result.preferredLocation).toBe('secondaryPreview')
})

test('toView preserves the secondary side bar location', () => {
  const result = toView(
    {
      id: 'sample.extension',
      path: '/extensions/sample',
      views: [],
    },
    {
      id: 'sample.views.chat',
      preferredLocation: 'secondarySideBar',
    },
    '',
    PlatformType.Remote,
  )

  expect(result.preferredLocation).toBe('secondarySideBar')
})

test('toView falls back to the side bar for unknown locations', () => {
  const result = toView(
    {
      id: 'sample.extension',
      path: '/extensions/sample',
      views: [],
    },
    {
      id: 'sample.views.chat',
      preferredLocation: 'auxiliaryBar' as unknown as 'sideBar',
    },
    '',
    PlatformType.Remote,
  )

  expect(result.preferredLocation).toBe('sideBar')
})

test('toView returns a short asset url for builtin view icons', () => {
  const result = toView(
    {
      builtin: true,
      id: 'sample.extension',
      path: 'file:///app/resources/extensions/sample-extension',
    },
    {
      icon: 'media/icon.svg',
      id: 'sample.views.chat',
      title: 'Chat',
    },
    '/assets',
    PlatformType.Electron,
  )

  expect(result.icon).toBe('/assets/extensions/sample-extension/media/icon.svg')
})

test('toView preserves the custom layout placement', () => {
  const result = toView(
    {
      id: 'sample.extension',
      path: '/extensions/sample',
      views: [],
    },
    {
      id: 'sample.views.board',
      placement: 'customLayout',
    },
    '',
    PlatformType.Remote,
  )

  expect(result.placement).toBe('customLayout')
})

test('toView defaults the placement to any', () => {
  const result = toView(
    {
      id: 'sample.extension',
      path: '/extensions/sample',
      views: [],
    },
    {
      id: 'sample.views.chat',
    },
    '',
    PlatformType.Remote,
  )

  expect(result.placement).toBe('any')
})

test('toView falls back to any placement for unknown values', () => {
  const result = toView(
    {
      id: 'sample.extension',
      path: '/extensions/sample',
      views: [],
    },
    {
      id: 'sample.views.chat',
      placement: 'anywhere' as unknown as 'any',
    },
    '',
    PlatformType.Remote,
  )

  expect(result.placement).toBe('any')
})
