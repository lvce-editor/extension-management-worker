export const getOrigin = (): string => {
  // location is missing outside browser and worker contexts, for example in Node.js
  const location = globalThis.location as WorkerLocation | undefined
  return location?.origin || 'http://localhost'
}
