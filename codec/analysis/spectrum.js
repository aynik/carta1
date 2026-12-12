/**
 * Carta1 spectral analysis application.
 */

import {
  MDCT_OVERLAP_SIZE,
  MDCT_SHORT_BLOCK_SIZE,
  MDCT_SIZE_SHORT,
} from '../core/constants.js'
import { calculateBandOffset } from '../core/geometry.js'
import { MDCT_BAND_CONFIGS, WINDOW_SHORT } from '../core/tables.js'
import { MDCT } from '../signal/mdct.js'
import { reverseSpectrum } from '../signal/order.js'
import { throwError } from '../utils.js'

/** @type {MDCT[]} */
const shortMdcts = MDCT_BAND_CONFIGS.map(
  ({ analysisScale }) => new MDCT(MDCT_SIZE_SHORT, analysisScale)
)
/** @type {MDCT[]} */
const longMdcts = MDCT_BAND_CONFIGS.map(
  ({ longMdctSize, analysisScale }) => new MDCT(longMdctSize, analysisScale)
)

/**
 * Build the ATRAC1 spectrum from analyzed bands.
 *
 * @param {object} context
 * @returns {Function}
 * @throws {Error} If the buffer pool is missing
 */
export function transformSpectrum(context) {
  const bufferPool =
    context?.bufferPool ??
    throwError('transformSpectrum: bufferPool is required')
  const state = bufferPool.encoder.state
  const scratch = bufferPool.encoder.scratch.mdct
  const overlapBuffers = state.mdctOverlap

  /**
   * @param {Float32Array} samples
   * @param {i32} bandIndex
   * @param {Object} config
   * @param {MDCT} transformFunction
   * @param {Float32Array} overlapBuffer
   * @param {Float32Array} destination
   * @param {i32} destinationOffset
   */
  function transformLongBlock(
    samples,
    bandIndex,
    config,
    transformFunction,
    overlapBuffer,
    destination,
    destinationOffset
  ) {
    const mdctInput = scratch.transformBuffers[transformFunction.size]
    mdctInput.fill(0)
    mdctInput.set(overlapBuffer, config.windowStart)

    applyTailWindowing(samples, overlapBuffer, config.size)
    mdctInput.set(samples, config.windowStart + MDCT_OVERLAP_SIZE)

    if (bandIndex > 0) {
      const spectrum = transformFunction.transform(
        mdctInput,
        scratch.fftBuffers,
        scratch.outputBuffers[config.size]
      )
      destination.set(
        reverseSpectrum(spectrum, scratch.reversalBuffers),
        destinationOffset
      )
    } else {
      transformFunction.transform(
        mdctInput,
        scratch.fftBuffers,
        destination,
        destinationOffset
      )
    }
  }

  /**
   * @param {Float32Array} samples
   * @param {i32} bandIndex
   * @param {Object} config
   * @param {Float32Array} overlapBuffer
   * @param {Float32Array} destination
   * @param {i32} destinationOffset
   */
  function transformShortBlocks(
    samples,
    bandIndex,
    config,
    overlapBuffer,
    destination,
    destinationOffset
  ) {
    const numBlocks = 1 << (config.size === 256 ? 3 : 2)
    const mdctInput = scratch.transformBuffers[MDCT_SIZE_SHORT]
    const shortOutput = scratch.outputBuffers[MDCT_SHORT_BLOCK_SIZE]

    for (let block = 0; block < numBlocks; block++) {
      const blockStart = block * MDCT_SHORT_BLOCK_SIZE
      const blockSamples = samples.subarray(
        blockStart,
        blockStart + MDCT_SHORT_BLOCK_SIZE
      )
      mdctInput.set(overlapBuffer, 0)

      applyTailWindowing(blockSamples, overlapBuffer, MDCT_SHORT_BLOCK_SIZE)
      mdctInput.set(blockSamples, MDCT_OVERLAP_SIZE)

      if (bandIndex > 0) {
        const spectrum = shortMdcts[bandIndex].transform(
          mdctInput,
          scratch.fftBuffers,
          shortOutput
        )
        destination.set(
          reverseSpectrum(spectrum, scratch.reversalBuffers),
          destinationOffset + blockStart
        )
      } else {
        shortMdcts[bandIndex].transform(
          mdctInput,
          scratch.fftBuffers,
          destination,
          destinationOffset + blockStart
        )
      }
    }
  }

  /**
   * @param {Float32Array} samples
   * @param {Float32Array} overlapBuffer
   * @param {i32} blockSize
   */
  function applyTailWindowing(samples, overlapBuffer, blockSize) {
    const tailStart = blockSize - MDCT_OVERLAP_SIZE
    for (let i = 0; i < MDCT_OVERLAP_SIZE; i++) {
      const tailValue = samples[tailStart + i]
      overlapBuffer[i] = WINDOW_SHORT[i] * tailValue
      samples[tailStart + i] = tailValue * WINDOW_SHORT[31 - i]
    }
  }

  /**
   * @param {object} input
   * @returns {object}
   */
  return (input) => {
    const { bands, blockModes, originalFrame } = input
    const coefficients = new Float32Array(512)

    for (let bandIndex = 0; bandIndex < bands.length; bandIndex++) {
      const config = MDCT_BAND_CONFIGS[bandIndex]
      const offset = calculateBandOffset(bandIndex)
      if (blockModes[bandIndex] === 0) {
        transformLongBlock(
          bands[bandIndex],
          bandIndex,
          config,
          longMdcts[bandIndex],
          overlapBuffers[bandIndex],
          coefficients,
          offset
        )
      } else {
        transformShortBlocks(
          bands[bandIndex],
          bandIndex,
          config,
          overlapBuffers[bandIndex],
          coefficients,
          offset
        )
      }
    }

    return { bands, coefficients, blockModes, originalFrame }
  }
}
