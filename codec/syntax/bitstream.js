/**
 * Carta1 bitstream syntax operators.
 *
 * This module provides low-level bitstream packing and unpacking operations
 * for reading and writing ATRAC1 frame data with bit-level precision.
 */

/**
 * Reject field widths outside the shared bitstream primitive's safe range.
 *
 * @param {number} bitCount
 * @returns {i32}
 */
function assertBitCount(bitCount) {
  if (!Number.isInteger(bitCount) || bitCount < 0 || bitCount > 32) {
    throw new RangeError(
      `Bit count must be an integer in 0..32, got ${bitCount}`
    )
  }
  return bitCount | 0
}

/**
 * Unpack an already-validated bit count from a buffer.
 *
 * @param {Uint8Array} buffer - Source buffer
 * @param {i32} bitPosition - Bit position to start reading from
 * @param {i32} bitCount - Validated number of bits to unpack (1..32)
 * @returns {number} Unpacked unsigned value
 * @nativeUnchecked Callers pass bounded bit positions and widths.
 */
function unpackBitsUnchecked(buffer, bitPosition, bitCount) {
  let byteIndex = bitPosition >> 3
  let bitOffset = bitPosition & 7
  const bufferLength = buffer.length

  // Fast path: fits in one byte
  if (bitOffset + bitCount <= 8 && byteIndex < bufferLength) {
    const shift = 8 - bitOffset - bitCount
    return (buffer[byteIndex] >>> shift) & ((1 << bitCount) - 1)
  }

  let value = 0
  let remaining = bitCount
  while (remaining > 0 && byteIndex < bufferLength) {
    const bitsAvailable = 8 - bitOffset
    const bitsToRead = remaining < bitsAvailable ? remaining : bitsAvailable
    const shift = bitsAvailable - bitsToRead
    const bits = (buffer[byteIndex] >>> shift) & ((1 << bitsToRead) - 1)

    value = ((value << bitsToRead) | bits) >>> 0
    remaining -= bitsToRead
    byteIndex++
    bitOffset = 0
  }

  return value
}

/**
 * Pack an already-validated bit count into a buffer.
 *
 * @param {Uint8Array} buffer - Destination buffer
 * @param {i32} bitPosition - Bit position to start writing at
 * @param {number} value - Value to pack
 * @param {i32} width - Validated number of bits to pack (1..32)
 * @returns {void}
 * @nativeUnchecked Callers pass bounded bit positions and widths.
 */
function packBitsUnchecked(buffer, bitPosition, value, width) {
  let byteIndex = bitPosition >> 3
  let bitOffset = bitPosition & 7
  const bufferLength = buffer.length
  const packedValue = Number(value) | 0

  // Fast path: fits in one byte
  if (bitOffset + width <= 8 && byteIndex < bufferLength) {
    const shift = 8 - bitOffset - width
    const mask = ((1 << width) - 1) << shift
    buffer[byteIndex] =
      (buffer[byteIndex] & ~mask) | ((packedValue << shift) & mask)
    return
  }

  let remaining = width
  while (remaining > 0 && byteIndex < bufferLength) {
    const bitsAvailable = 8 - bitOffset
    const bitsToWrite = remaining < bitsAvailable ? remaining : bitsAvailable
    const valueShift = remaining - bitsToWrite
    const maskWidth = (1 << bitsToWrite) - 1
    const valueBits = (packedValue >>> valueShift) & maskWidth
    const byteShift = bitsAvailable - bitsToWrite
    const mask = maskWidth << byteShift

    buffer[byteIndex] = (buffer[byteIndex] & ~mask) | (valueBits << byteShift)

    remaining -= bitsToWrite
    byteIndex++
    bitOffset = 0
  }
}

/**
 * Pack bits into a buffer at a specific bit position
 * @param {Uint8Array} buffer - Destination buffer
 * @param {i32} bitPosition - Bit position to start writing at
 * @param {number} value - Value to pack
 * @param {number} bitCount - Number of bits to pack
 * @returns {void}
 */
export function packBits(buffer, bitPosition, value, bitCount) {
  const width = assertBitCount(bitCount)
  if (width === 0) return
  packBitsUnchecked(buffer, bitPosition, value, width)
}

/**
 * Unpack bits from a buffer at a specific bit position
 * @param {Uint8Array} buffer - Source buffer
 * @param {i32} bitPosition - Bit position to start reading from
 * @param {number} bitCount - Number of bits to unpack
 * @returns {number} Unpacked unsigned value
 */
export function unpackBits(buffer, bitPosition, bitCount) {
  const width = assertBitCount(bitCount)
  if (width === 0) return 0
  return unpackBitsUnchecked(buffer, bitPosition, width)
}

/**
 * Unpack signed bits from a buffer at a specific bit position
 * @param {Uint8Array} buffer - Source buffer
 * @param {i32} bitPosition - Bit position to start reading from
 * @param {number} bitCount - Number of bits to unpack
 * @returns {i32} Unpacked signed value (two's complement)
 */
export function unpackSignedBits(buffer, bitPosition, bitCount) {
  const width = assertBitCount(bitCount)
  if (width === 0) return 0
  const value = unpackBitsUnchecked(buffer, bitPosition, width)
  const shift = 32 - width
  return (value << shift) >> shift
}
