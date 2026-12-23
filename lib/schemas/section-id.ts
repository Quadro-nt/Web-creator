let sectionCounter = 0

/**
 * Generates a collision-resistant section identifier.
 * Safe to invoke from both Server Route Handlers and Client Components.
 */
export function createUniqueSectionId(prefix: string): string {
  sectionCounter += 1
  return `${prefix}-${Date.now().toString(36)}-${sectionCounter}`
}
