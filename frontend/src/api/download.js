import api from './client'

/**
 * Download a protected backend file via Axios (carries the JWT).
 * Browser-native `<a href>` links skip the Authorization header,
 * causing 401 on authenticated download endpoints — this fixes that.
 *
 * @param {string} apiPath  e.g. '/nda/3/download'
 * @param {string} filename e.g. 'NDA_Rahul.pdf'
 */
export async function downloadFile(apiPath, filename) {
  try {
    const { data } = await api.get(apiPath, { responseType: 'blob' })
    const url = URL.createObjectURL(data)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  } catch (e) {
    console.error('[download]', e)
    alert('Download failed — please try again.')
  }
}
