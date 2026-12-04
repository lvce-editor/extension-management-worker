import * as HttpHeader from '../HttpHeader/HttpHeader.ts'

export const createResponseFromData = (data: unknown): Response => {
  const responseString = JSON.stringify(data)
  const response = new Response(responseString, {
    headers: {
      [HttpHeader.ContentLength]: String(responseString.length),
      [HttpHeader.ContentType]: 'application/json',
    },
  })
  return response
}
