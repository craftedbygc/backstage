/**
 * Initiates a file download for the provided data with the provided file name
 *
 * @param content - The content to save
 * @param fileName - The name of the file to save
 */
export function downloadFile(content: string | Blob, fileName: string) {
  const file = new File([content], fileName)
  const objUrl = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), {
    href: objUrl,
    target: '_blank',
    rel: 'noopener',
  })
  a.setAttribute('download', fileName)
  a.click()

  setTimeout(() => {
    URL.revokeObjectURL(objUrl)
  }, 40000)
}

/** e.g. `Butterfly.backstage-project-state.json` */
export function projectStateFileName(projectId: string): string {
  const slug = projectId.replace(/[^\w\d'_\-]+/g, ' ').trim()
  return `${slug}.backstage-project-state.json`
}
