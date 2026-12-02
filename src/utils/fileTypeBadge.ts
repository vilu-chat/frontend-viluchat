interface FileTypeBadge {
  label: string
  colorClass: string
}

const BADGE_LABEL_MAX_LENGTH = 4

const COLOR_BY_EXTENSION: Record<string, string> = {
  xlsx: 'bg-green-700',
  xls: 'bg-green-700',
  csv: 'bg-green-700',
  pdf: 'bg-red-600',
  doc: 'bg-blue-600',
  docx: 'bg-blue-600',
  ppt: 'bg-orange-600',
  pptx: 'bg-orange-600',
  zip: 'bg-yellow-700',
}

export function fileTypeBadge(fileName: string): FileTypeBadge {
  const dot = fileName.lastIndexOf('.')
  const extension = dot >= 0 ? fileName.slice(dot + 1).toLowerCase() : ''
  return {
    label: (extension || 'file').slice(0, BADGE_LABEL_MAX_LENGTH).toUpperCase(),
    colorClass: COLOR_BY_EXTENSION[extension] ?? 'bg-base-content/30',
  }
}
