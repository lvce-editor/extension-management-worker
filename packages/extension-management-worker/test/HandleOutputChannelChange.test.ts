import type { Rpc } from '@lvce-editor/rpc'
import { afterEach, expect, jest, test } from '@jest/globals'
import { createExtensionCommandMap } from '../src/parts/CreateExtensionCommandMap/CreateExtensionCommandMap.ts'
import { handleOutputChannelChange } from '../src/parts/HandleOutputChannelChange/HandleOutputChannelChange.ts'
import * as OutputWorker from '../src/parts/OutputWorker/OutputWorker.ts'

const connect = () => {
  const send = jest.fn()
  OutputWorker.set({ send } as unknown as Rpc)
  return send
}

afterEach(() => {
  OutputWorker.set(undefined)
})

test('sends the channel uri to the output worker', () => {
  const send = connect()
  handleOutputChannelChange('sample 1', 'build')
  expect(send.mock.calls).toStrictEqual([['Output.handleExtensionOutputChange', 'extension-output://sample%201/build', undefined]])
})

test('includes the application id', () => {
  const send = connect()
  handleOutputChannelChange('sample.extension', 'build', 'preview')
  expect(send.mock.calls).toStrictEqual([['Output.handleExtensionOutputChange', 'extension-output://sample.extension/build', 'preview']])
})

test('does nothing while no output worker is connected', () => {
  expect(() => handleOutputChannelChange('sample.extension', 'build')).not.toThrow()
})

test.each([undefined, null, 1, ''])('rejects an invalid output channel id (%p)', (id) => {
  const send = connect()
  expect(() => handleOutputChannelChange('sample.extension', id)).toThrow('Output channel id must be a non-empty string')
  expect(send).not.toHaveBeenCalled()
})

test('extensions can only report changes of their own channels', () => {
  const send = connect()
  createExtensionCommandMap('sample.extension')['Extensions.handleOutputChannelChange']('build')
  expect(send.mock.calls).toStrictEqual([['Output.handleExtensionOutputChange', 'extension-output://sample.extension/build', undefined]])
})
