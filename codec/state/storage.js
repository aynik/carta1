/** Carta1 Audio Codec - Reusable typed-array ownership. */

import {
  EncoderState,
  SoundUnitAllocationScratch,
  TransientAnalysisScratch,
} from './encoder.js'
import { DecoderState } from './decoder.js'
import { MdctScratch, QmfScratch } from './transform.js'

/**
 * Own reusable codec storage according to the lifetime of its contents.
 *
 * - `state` is committed history with meaning across chronological frames;
 * - `scratch` is private to one algorithm call and carries no stage meaning.
 */
export class BufferPool {
  /** Defer encoder and decoder storage until each direction is requested. */
  constructor() {
    this._encoder = null
    this._decoder = null
  }

  /** @returns {object} Reusable encoder state and scratch storage. */
  get encoder() {
    if (!this._encoder) {
      this._encoder = {
        state: new EncoderState(),
        scratch: {
          qmf: new QmfScratch(),
          transient: new TransientAnalysisScratch(),
          mdct: new MdctScratch(),
          allocation: new SoundUnitAllocationScratch(),
        },
      }
    }
    return this._encoder
  }

  /** @returns {object} Reusable decoder state and scratch storage. */
  get decoder() {
    if (!this._decoder) {
      this._decoder = {
        state: new DecoderState(),
        scratch: {
          mdct: new MdctScratch(),
          qmf: new QmfScratch(),
        },
      }
    }
    return this._decoder
  }
}
