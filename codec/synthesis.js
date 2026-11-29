/**
 * Carta1 synthesis stage.
 */

import { pipe } from './utils.js'
import { synthesizeBands } from './synthesis/bands.js'
import { synthesizeSpectrum } from './synthesis/spectrum.js'

/**
 * Synthesize PCM from the dequantized ATRAC1 spectrum.
 *
 * @param {object} context
 * @returns {Function}
 */
export function synthesize(context) {
  return pipe(context, synthesizeSpectrum, synthesizeBands)
}
