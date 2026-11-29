/**
 * Carta1 AEA container boundary.
 */

import {
  AEA_CHANNEL_COUNT_OFFSET,
  AEA_FRAME_COUNT_OFFSET,
  AEA_HEADER_SIZE,
  AEA_PRIMING_SAMPLE_COUNT_OFFSET,
  AEA_SOURCE_SAMPLE_COUNT_OFFSET,
  AEA_TITLE_OFFSET,
  AEA_TITLE_SIZE,
  STREAM_PRIMING_SAMPLES,
} from '../core/constants.js'
import { AEA_MAGIC } from '../core/tables.js'

const UTF8_ENCODER = new TextEncoder()
const UTF8_DECODER = new TextDecoder()

/**
 * Validate a title for the fixed-width AEA title field.
 *
 * @param {string} title
 * @returns {{valid: boolean, error?: string}}
 */
export function validateAeaTitle(title) {
  const byteLength = UTF8_ENCODER.encode(title).length
  const maxByteLength = AEA_TITLE_SIZE - 1

  if (byteLength > maxByteLength) {
    return {
      valid: false,
      error: `Title is too long (${byteLength} UTF-8 bytes). Maximum allowed: ${maxByteLength} bytes`,
    }
  }

  return { valid: true }
}

/**
 * AEA file-format handler.
 */
export class AeaFile {
  /**
   * Create an AEA header.
   *
   * @param {string} [title='']
   * @param {number} [frameCount=0]
   * @param {i32} [channelCount=1]
   * @param {number} [sampleCount=0]
   * @param {number} [primingSampleCount=STREAM_PRIMING_SAMPLES]
   * @returns {Uint8Array}
   */
  static createHeader(
    title = '',
    frameCount = 0,
    channelCount = 1,
    sampleCount = 0,
    primingSampleCount = STREAM_PRIMING_SAMPLES
  ) {
    if (channelCount !== 1 && channelCount !== 2) {
      throw new RangeError(`Unsupported channel count: ${channelCount}`)
    }
    if (!Number.isInteger(frameCount) || frameCount < 0) {
      throw new RangeError(`Invalid frame count: ${frameCount}`)
    }
    const header = new Uint8Array(AEA_HEADER_SIZE)
    const view = new DataView(header.buffer)
    header.set(AEA_MAGIC, 0)

    UTF8_ENCODER.encodeInto(
      title,
      header.subarray(AEA_TITLE_OFFSET, AEA_TITLE_OFFSET + AEA_TITLE_SIZE - 1)
    )
    view.setUint32(AEA_FRAME_COUNT_OFFSET, frameCount, true)
    header[AEA_CHANNEL_COUNT_OFFSET] = channelCount
    view.setUint32(
      AEA_PRIMING_SAMPLE_COUNT_OFFSET,
      primingSampleCount >>> 0,
      true
    )
    view.setUint32(AEA_SOURCE_SAMPLE_COUNT_OFFSET, sampleCount >>> 0, true)
    return header
  }

  /**
   * Parse an AEA header.
   *
   * @param {Uint8Array} header
   * @returns {object} Container metadata.
   * @throws {Error} If the header is invalid
   */
  static parseHeader(header) {
    if (!(header instanceof Uint8Array) || header.length !== AEA_HEADER_SIZE) {
      throw new Error(`Header must be ${AEA_HEADER_SIZE} bytes`)
    }

    for (let i = 0; i < AEA_MAGIC.length; i++) {
      if (header[i] !== AEA_MAGIC[i]) {
        throw new Error('Invalid AEA file')
      }
    }

    const channelCount = header[AEA_CHANNEL_COUNT_OFFSET]
    if (channelCount !== 1 && channelCount !== 2) {
      throw new Error(`Unsupported channel count: ${channelCount}`)
    }

    const view = new DataView(
      header.buffer,
      header.byteOffset,
      header.byteLength
    )
    const titleRegion = header.subarray(
      AEA_TITLE_OFFSET,
      AEA_TITLE_OFFSET + AEA_TITLE_SIZE
    )
    const titleEnd = titleRegion.indexOf(0)
    const titleLength = titleEnd === -1 ? AEA_TITLE_SIZE : titleEnd
    const title = UTF8_DECODER.decode(titleRegion.subarray(0, titleLength))

    return {
      title,
      frameCount: view.getUint32(AEA_FRAME_COUNT_OFFSET, true),
      channelCount,
      primingSampleCount: view.getUint32(AEA_PRIMING_SAMPLE_COUNT_OFFSET, true),
      sampleCount: view.getUint32(AEA_SOURCE_SAMPLE_COUNT_OFFSET, true),
    }
  }
}
