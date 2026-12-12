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
 * @param {QmfSynthesisState} state
 * @param {Float32Array} output
 * @returns {Float32Array}
 */
function synthesizePair(bands, state, output) {
  state.delayRow = synthesizeQmf(bands, state.delay, state.delayRow, output)
  return output
}

/**
 * Scale synthesized PCM samples in place.
 *
 * @param {Float32Array} samples
 * @nativeUnchecked Buffer length bounds the loop.
 */
function scalePcmFrame(samples) {
  for (let i = 0; i < samples.length; i++) {
    samples[i] *= PCM16_NORM_GAIN
  }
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
  const midPair = [null, null]
  const lowPair = [null, null]
  let stage2Scratch = new Float32Array(256)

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
    const stage2Length = bands[0].length * 2
    if (stage2Scratch.length !== stage2Length) {
      stage2Scratch = new Float32Array(stage2Length)
    }
    midPair[0] = bands[0]
    midPair[1] = bands[1]
    const stage2 = synthesizePair(midPair, states.midBand, stage2Scratch)
    lowPair[0] = stage2
    lowPair[1] = highBand
    const stage1 = synthesizePair(
      lowPair,
      states.lowBand,
      new Float32Array(stage2Length * 2)
    )

    state.qmfHighBandDelay.set(
      delayedHigh.subarray(
        highLength,
        highLength + state.qmfHighBandDelay.length
      )
    )

    scalePcmFrame(stage1)

    return stage1
  }
}
