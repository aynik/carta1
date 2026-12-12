/**
 * Carta1 spectral synthesis application.
 */

import {
  MAX_MDCT_SIZE,
  MDCT_SHORT_BLOCK_SIZE,
  MDCT_SIZE_SHORT,
  MDCT_TAIL_WINDOW_SIZE,
} from '../core/constants.js'
import { extractBandCoefficients } from '../core/geometry.js'
import { MDCT_BAND_CONFIGS, WINDOW_SHORT } from '../core/tables.js'
import { IMDCT } from '../signal/mdct.js'
import { reverseSpectrum } from '../signal/order.js'
import { throwError } from '../utils.js'

const shortImdct = new IMDCT(MDCT_SIZE_SHORT, MDCT_SIZE_SHORT)
const longImdcts = MDCT_BAND_CONFIGS.map(
  ({ longMdctSize }) => new IMDCT(longMdctSize, longMdctSize)
)

/**
 * Write windowed overlap-add samples directly into a destination buffer.
 *
 * @param {Float32Array} previous Previous block samples.
 * @param {i32} previousOffset First sample index in previous.
 * @param {Float32Array} current Current block samples.
 * @param {i32} currentOffset First sample index in current.
 * @param {Float32Array|Float64Array} window Window coefficients.
 * @param {Float32Array} destination Output buffer.
 * @param {i32} destinationOffset First sample index in destination.
 * @param {i32} size Half-overlap sample count.
 * @nativeUnchecked Native callers supply frame-bounded buffers and indices.
 */
function overlapAddInto(
  previous,
  previousOffset,
  current,
  currentOffset,
  window,
  destination,
  destinationOffset,
  size
) {
  const fullSize = size * 2
  for (let index = 0; index < size; index++) {
    const headWindow = window[index]
    const tailWindow = window[fullSize - 1 - index]
    const previousSample = previous[previousOffset + index]
    const currentSample = current[currentOffset + size - 1 - index]
    destination[destinationOffset + index] =
      previousSample * tailWindow - currentSample * headWindow
    destination[destinationOffset + fullSize - 1 - index] =
      previousSample * headWindow + currentSample * tailWindow
  }
}

/**
 * Combine adjacent inverse-transform blocks through the codec window.
 *
 * @param {Float32Array} previous Previous block samples.
 * @param {Float32Array} current Current block samples.
 * @param {Float32Array|Float64Array} window Window coefficients.
 * @returns {Float32Array} Overlap-added samples.
 */
export function overlapAdd(previous, current, window) {
  const size = previous.length
  const output = new Float32Array(size * 2)
  overlapAddInto(previous, 0, current, 0, window, output, 0, size)
  return output
}

/**
 * Synthesize time-domain bands from the ATRAC1 spectrum.
 *
 * @param {object} context
 * @returns {Function}
 * @throws {Error} If the buffer pool is missing
 */
export function synthesizeSpectrum(context) {
  const bufferPool =
    context?.bufferPool ??
    throwError('synthesizeSpectrum: bufferPool is required')
  const state = bufferPool.decoder.state
  const scratch = bufferPool.decoder.scratch.mdct
  const overlapBuffers = state.imdctOverlap
  const previousTail = scratch.previousTail

  /**
   * @param {Float32Array} coefficients
   * @param {i32} bandIndex
   * @param {Float32Array} overlapBuffer
   * @param {Object} config
   * @param {IMDCT} transformFunction
   * @returns {Float32Array}
   * @nativeUnchecked Band geometry bounds all transform and overlap buffers.
   */
  function inverseLongBlock(
    coefficients,
    bandIndex,
    overlapBuffer,
    config,
    transformFunction
  ) {
    /** @type {i32} */
    const bandSize = config.size
    let blockSpectrum = coefficients
    if (bandIndex > 0) {
      blockSpectrum = reverseSpectrum(coefficients, scratch.reversalBuffers)
    }

    /** @type {Float32Array} */
    const inverse = transformFunction.transform(
      blockSpectrum,
      scratch.fftBuffers,
      scratch.outputBuffers[transformFunction.size]
    )
    const inverseStart = inverse.length >> 2
    /** @type {Float32Array} */
    const inverseBuffer = scratch.transformBuffers[MAX_MDCT_SIZE]

    for (let i = 0; i < bandSize; i++) {
      inverseBuffer[i] = inverse[inverseStart + i]
    }

    const tailOffset = bandSize * 2 - MDCT_TAIL_WINDOW_SIZE
    for (let i = 0; i < MDCT_TAIL_WINDOW_SIZE; i++) {
      previousTail[i] = overlapBuffer[tailOffset + i]
    }

    overlapAddInto(
      previousTail,
      0,
      inverseBuffer,
      0,
      WINDOW_SHORT,
      overlapBuffer,
      0,
      MDCT_TAIL_WINDOW_SIZE
    )

    const copyLength = bandSize - 32
    for (let i = 0; i < copyLength; i++) {
      overlapBuffer[32 + i] = inverseBuffer[MDCT_TAIL_WINDOW_SIZE + i]
    }

    for (let i = 0; i < MDCT_TAIL_WINDOW_SIZE; i++) {
      overlapBuffer[tailOffset + i] =
        inverseBuffer[bandSize - MDCT_TAIL_WINDOW_SIZE + i]
    }

    return overlapBuffer.subarray(0, bandSize)
  }

  /**
   * @param {Float32Array} coefficients
   * @param {i32} bandIndex
   * @param {Float32Array} overlapBuffer
   * @param {Object} config
   * @returns {Float32Array}
   * @nativeUnchecked Band geometry bounds all transform and overlap buffers.
   */
  function inverseShortBlocks(coefficients, bandIndex, overlapBuffer, config) {
    /** @type {i32} */
    const bandSize = config.size
    const numBlocks = 1 << (bandSize === 256 ? 3 : 2)
    /** @type {Float32Array} */
    const inverseBuffer = scratch.transformBuffers[MAX_MDCT_SIZE]
    /** @type {Float32Array} */
    const shortOutput = scratch.outputBuffers[MDCT_SIZE_SHORT]

    const tailOffset = bandSize * 2 - MDCT_TAIL_WINDOW_SIZE
    for (let i = 0; i < MDCT_TAIL_WINDOW_SIZE; i++) {
      previousTail[i] = overlapBuffer[tailOffset + i]
    }

    let start = 0
    for (let block = 0; block < numBlocks; block++) {
      let blockSpectrum = coefficients.subarray(
        start,
        start + MDCT_SHORT_BLOCK_SIZE
      )
      if (bandIndex > 0) {
        blockSpectrum = reverseSpectrum(blockSpectrum, scratch.reversalBuffers)
      }

      /** @type {Float32Array} */
      const inverse = shortImdct.transform(
        blockSpectrum,
        scratch.fftBuffers,
        shortOutput
      )
      const inverseStart = inverse.length >> 2
      for (let i = 0; i < MDCT_SHORT_BLOCK_SIZE; i++) {
        inverseBuffer[start + i] = inverse[inverseStart + i]
      }

      overlapAddInto(
        previousTail,
        0,
        inverseBuffer,
        start,
        WINDOW_SHORT,
        overlapBuffer,
        start,
        MDCT_TAIL_WINDOW_SIZE
      )

      for (let i = 0; i < MDCT_TAIL_WINDOW_SIZE; i++) {
        previousTail[i] = inverseBuffer[start + MDCT_TAIL_WINDOW_SIZE + i]
      }

      start += MDCT_SHORT_BLOCK_SIZE
    }

    for (let i = 0; i < MDCT_TAIL_WINDOW_SIZE; i++) {
      overlapBuffer[tailOffset + i] =
        inverseBuffer[bandSize - MDCT_TAIL_WINDOW_SIZE + i]
    }

    return overlapBuffer.subarray(0, bandSize)
  }

  /**
   * @param {object} input
   * @returns {Array<Float32Array>}
   */
  return (input) => {
    const { coefficients, blockModes } = input
    const bands = new Array(MDCT_BAND_CONFIGS.length)
    for (let bandIndex = 0; bandIndex < MDCT_BAND_CONFIGS.length; bandIndex++) {
      const config = MDCT_BAND_CONFIGS[bandIndex]
      const bandCoefficients = extractBandCoefficients(coefficients, bandIndex)
      bands[bandIndex] =
        blockModes[bandIndex] === 0
          ? inverseLongBlock(
              bandCoefficients,
              bandIndex,
              overlapBuffers[bandIndex],
              config,
              longImdcts[bandIndex]
            )
          : inverseShortBlocks(
              bandCoefficients,
              bandIndex,
              overlapBuffers[bandIndex],
              config
            )
    }
    return bands
  }
}
