/**
 * Carta1 structured-frame syntax.
 *
 * Handles serialization and deserialization of ATRAC1 audio frames.
 * Provides functions for packing encoded frame data into binary format and unpacking
 * it back into structured data for processing.
 *
 * The module manages:
 * - Frame data serialization/deserialization with proper bit packing
 * - AEA file header creation and parsing
 * - Binary format compliance for ATRAC1 specification
 */

import {
  SOUND_UNIT_SIZE,
  FRAME_HEADER_BITS,
  FRAME_WORD_LENGTH_BITS,
  FRAME_SCALE_FACTOR_BITS,
} from '../core/constants.js'
import { BFU_AMOUNTS, SPECS_PER_BFU, WORD_LENGTH_BITS } from '../core/tables.js'
import { packBits, unpackBits, unpackSignedBits } from './bitstream.js'

/**
 * @typedef {object} EncodedFrame
 * @property {i32} nBfu - Number of coded frequency units.
 * @property {number[]} blockModes - Transform mode for each frequency band.
 * @property {Int32Array} scaleFactorIndices - Quantization scales.
 * @property {Int32Array} wordLengthIndices - Coefficient word lengths.
 * @property {Int32Array[]} quantizedCoefficients - Coefficients per unit.
 */

/**
 * Validate ATRAC1 per-band block modes.
 *
 * @param {number[]} blockModes
 * @throws {RangeError} If any band block mode is unsupported
 */
function assertBlockModes(blockModes) {
  if (
    !blockModes ||
    blockModes.length !== 3 ||
    (blockModes[0] !== 0 && blockModes[0] !== 2) ||
    (blockModes[1] !== 0 && blockModes[1] !== 2) ||
    (blockModes[2] !== 0 && blockModes[2] !== 3)
  ) {
    throw new RangeError(`Invalid ATRAC1 block modes: ${blockModes}`)
  }
}

/**
 * Serializes encoded frame data into binary format
 * @param {EncodedFrame} frameData - The encoded frame data to serialize
 * @returns {Uint8Array} Serialized frame data buffer
 */
export function serializeFrame(frameData) {
  const buffer = new Uint8Array(SOUND_UNIT_SIZE)
  const payload = buffer.subarray(0, SOUND_UNIT_SIZE - 2)

  // Pack header (16 bits)
  const bfuIndex = BFU_AMOUNTS.indexOf(frameData.nBfu)
  if (bfuIndex === -1) {
    throw new RangeError(`Invalid ATRAC1 BFU count: ${frameData.nBfu}`)
  }
  assertBlockModes(frameData.blockModes)

  const header =
    ((2 - frameData.blockModes[0]) << 14) |
    ((2 - frameData.blockModes[1]) << 12) |
    ((3 - frameData.blockModes[2]) << 10) |
    (bfuIndex << 5)

  buffer[0] = (header >> 8) & 0xff
  buffer[1] = header & 0xff
  let bitPosition = FRAME_HEADER_BITS

  // Pack word lengths (4 bits each)
  for (let i = 0; i < frameData.nBfu; i++) {
    packBits(
      payload,
      bitPosition,
      frameData.wordLengthIndices[i],
      FRAME_WORD_LENGTH_BITS
    )
    bitPosition += FRAME_WORD_LENGTH_BITS
  }

  // Pack scale factors (6 bits each)
  for (let i = 0; i < frameData.nBfu; i++) {
    packBits(
      payload,
      bitPosition,
      frameData.scaleFactorIndices[i],
      FRAME_SCALE_FACTOR_BITS
    )
    bitPosition += FRAME_SCALE_FACTOR_BITS
  }

  // Pack quantized coefficients
  for (let i = 0; i < frameData.nBfu; i++) {
    const bitsPerSample = WORD_LENGTH_BITS[frameData.wordLengthIndices[i]]
    if (bitsPerSample > 0) {
      const coefficients = frameData.quantizedCoefficients[i]
      for (const coefficient of coefficients) {
        const value =
          coefficient < 0 ? coefficient + (1 << bitsPerSample) : coefficient
        packBits(payload, bitPosition, value, bitsPerSample)
        bitPosition += bitsPerSample
      }
    }
  }

  // Mirror 16-bit Sound-Unit header into final two trailer bytes
  buffer[SOUND_UNIT_SIZE - 2] = buffer[0]
  buffer[SOUND_UNIT_SIZE - 1] = buffer[1]

  return buffer
}

/**
 * Deserializes binary frame data back into structured format
 * @param {Uint8Array} buffer - Binary frame data buffer
 * @returns {EncodedFrame} Deserialized frame data
 * @throws {Error} If buffer size is invalid
 */
export function deserializeFrame(buffer) {
  if (buffer.length !== SOUND_UNIT_SIZE) {
    throw new Error(`Frame must be ${SOUND_UNIT_SIZE} bytes`)
  }

  const payload = buffer.subarray(0, SOUND_UNIT_SIZE - 2)

  // Unpack header
  const header = (buffer[0] << 8) | buffer[1]
  const blockModes = [
    2 - ((header >> 14) & 3),
    2 - ((header >> 12) & 3),
    3 - ((header >> 10) & 3),
  ]
  assertBlockModes(blockModes)
  const bfuIndex = (header >> 5) & 7
  const nBfu = BFU_AMOUNTS[bfuIndex]

  let bitPosition = FRAME_HEADER_BITS

  // Unpack word lengths
  const wordLengthIndices = new Int32Array(nBfu)
  for (let i = 0; i < nBfu; i++) {
    wordLengthIndices[i] = unpackBits(
      payload,
      bitPosition,
      FRAME_WORD_LENGTH_BITS
    )
    bitPosition += FRAME_WORD_LENGTH_BITS
  }

  // Unpack scale factors
  const scaleFactorIndices = new Int32Array(nBfu)
  for (let i = 0; i < nBfu; i++) {
    scaleFactorIndices[i] = unpackBits(
      payload,
      bitPosition,
      FRAME_SCALE_FACTOR_BITS
    )
    bitPosition += FRAME_SCALE_FACTOR_BITS
  }

  // Unpack coefficients
  const quantizedCoefficients = []
  for (let i = 0; i < nBfu; i++) {
    const bitsPerSample = WORD_LENGTH_BITS[wordLengthIndices[i]]
    const bfuSize = SPECS_PER_BFU[i]
    const coefficients = new Int32Array(bfuSize)

    if (bitsPerSample > 0) {
      for (let j = 0; j < bfuSize; j++) {
        coefficients[j] = unpackSignedBits(payload, bitPosition, bitsPerSample)
        bitPosition += bitsPerSample
      }
    }

    quantizedCoefficients.push(coefficients)
  }

  return {
    nBfu,
    scaleFactorIndices,
    wordLengthIndices,
    quantizedCoefficients,
    blockModes,
  }
}
