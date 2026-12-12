/** Fixed reusable transform storage for ATRAC1 QMF and MDCT kernels. */

import {
  MDCT_SHORT_BLOCK_SIZE,
  MDCT_SIZE_LONG_HIGH,
  MDCT_SIZE_LONG_LOW_MID,
  MDCT_SIZE_SHORT,
  MDCT_TAIL_WINDOW_SIZE,
  QMF_ANALYSIS_DELAY_SAMPLES,
  QMF_HIGH_BAND_DELAY,
} from '../core/constants.js'

/**
 * Reusable windows for two-band QMF analysis and high-band alignment.
 *
 * @nativeStable Own data descriptors and field order stay fixed after construction.
 */
export class QmfScratch {
  /** Allocate sliding analysis windows and high-band delay windows. */
  constructor() {
    this.analysisWindows = {
      256: new Float32Array(QMF_ANALYSIS_DELAY_SAMPLES + 256),
      512: new Float32Array(QMF_ANALYSIS_DELAY_SAMPLES + 512),
    }
    this.highBandWindows = {
      256: new Float32Array(QMF_HIGH_BAND_DELAY + 256),
    }
  }
}

/**
 * Fixed work vectors for forward MDCT and inverse IMDCT band transforms.
 *
 * @nativeStable Own data descriptors and field order stay fixed after construction.
 */
export class MdctScratch {
  /** Allocate input/output framing buffers, complex FFT rows, and reversal buffers. */
  constructor() {
    this.transformBuffers = {
      64: new Float32Array(MDCT_SIZE_SHORT),
      256: new Float32Array(MDCT_SIZE_LONG_LOW_MID),
      512: new Float32Array(MDCT_SIZE_LONG_HIGH),
    }
    this.outputBuffers = {
      32: new Float32Array(MDCT_SHORT_BLOCK_SIZE),
      64: new Float32Array(MDCT_SIZE_SHORT),
      128: new Float32Array(128),
      256: new Float32Array(MDCT_SIZE_LONG_LOW_MID),
      512: new Float32Array(MDCT_SIZE_LONG_HIGH),
    }
    this.previousTail = new Float32Array(MDCT_TAIL_WINDOW_SIZE)
    this.fftBuffers = {
      16: {
        real: new Float32Array(16),
        imaginary: new Float32Array(16),
      },
      64: {
        real: new Float32Array(64),
        imaginary: new Float32Array(64),
      },
      128: {
        real: new Float32Array(128),
        imaginary: new Float32Array(128),
      },
    }
    this.reversalBuffers = {
      32: new Float32Array(32),
      128: new Float32Array(128),
      256: new Float32Array(256),
    }
  }
}
