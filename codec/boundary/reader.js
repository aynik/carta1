/**
 * Carta1 Audio Codec - File Readers
 *
 * This module provides file reading utilities for AEA format files,
 * supporting both metadata parsing and streaming frame iteration.
 */

import fs from 'fs'
import { AeaFile } from './container.js'
import { deserializeFrame } from '../syntax/frame.js'
import { AEA_HEADER_SIZE, SOUND_UNIT_SIZE } from '../core/constants.js'

/**
 * AEA file reader with async iteration support for streaming frame processing
 */
export class AeaReader {
  /**
   * Create a new AEA file reader
   * @param {string} filePath - Path to the AEA file
   */
  constructor(filePath) {
    this.filePath = filePath
    this.metadata = null
  }

  /**
   * Load and parse AEA file metadata from header
   * @returns {Promise<void>}
   */
  async loadMetadata() {
    const handle = await fs.promises.open(this.filePath, 'r')
    try {
      const buffer = Buffer.alloc(AEA_HEADER_SIZE)
      const { bytesRead } = await handle.read(buffer, 0, AEA_HEADER_SIZE, 0)
      if (bytesRead !== AEA_HEADER_SIZE) {
        throw new Error(`Header must be ${AEA_HEADER_SIZE} bytes`)
      }
      this.metadata = AeaFile.parseHeader(buffer)
    } finally {
      await handle.close()
    }
  }

  /**
   * Async iterator for streaming frame data
   * @yields {Object} Deserialized frame data
   */
  async *[Symbol.asyncIterator]() {
    const stream = fs.createReadStream(this.filePath, {
      start: AEA_HEADER_SIZE,
    })
    let buffer = Buffer.alloc(0)

    for await (const chunk of stream) {
      buffer = Buffer.concat([buffer, chunk])
      while (buffer.length >= SOUND_UNIT_SIZE) {
        const frameData = buffer.subarray(0, SOUND_UNIT_SIZE)
        buffer = buffer.subarray(SOUND_UNIT_SIZE)
        yield deserializeFrame(frameData)
      }
    }
  }
}
