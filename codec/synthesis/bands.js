/**
 * Carta1 QMF band synthesis application.
 */

import { PCM16_NORM_GAIN } from '../core/constants.js'
import { synthesizeQmf } from '../signal/qmf.js'
import { throwError } from '../utils.js'

/**
 * Join two subband rows through a two-band QMF synthesis stage.
 *
 * @param {Float32Array[]} bands
 * @param {object} state
 * @returns {Float32Array}
 */
function synthesizePair(bands, state) {
  const output = new Float32Array(bands[0].length * 2)
  state.delayRow = synthesizeQmf(bands, state.delay, state.delayRow, output)
  return output
}

/**
 * Synthesize full-spectrum PCM from frequency bands.
 *
 * @param {object} context
 * @returns {Function}
 * @throws {Error} If the buffer pool is missing
 */
export function synthesizeBands(context) {
  const bufferPool =
    context?.bufferPool ?? throwError('synthesizeBands: bufferPool is required')
  const state = bufferPool.decoder.state
  const states = state.qmfSynthesisStates
  const scratch = bufferPool.decoder.scratch.qmf

  /**
   * @param {Array<Float32Array>} bands
   * @returns {Float32Array}
   */
  return (bands) => {
    const highLength = bands[2].length
    const delayedHigh = scratch.highBandWindows[highLength]
    delayedHigh.set(state.qmfHighBandDelay)
    delayedHigh.set(bands[2], state.qmfHighBandDelay.length)

    const highBand = delayedHigh.subarray(0, highLength)
    const stage2 = synthesizePair([bands[0], bands[1]], states.midBand)
    const stage1 = synthesizePair([stage2, highBand], states.lowBand)

    state.qmfHighBandDelay.set(
      delayedHigh.subarray(
        highLength,
        highLength + state.qmfHighBandDelay.length
      )
    )

    for (let i = 0; i < stage1.length; i++) {
      stage1[i] *= PCM16_NORM_GAIN
    }

    return stage1
  }
}
