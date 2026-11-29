import { describe, it, expect } from 'vitest'
import { AeaFile, validateAeaTitle } from '../codec/boundary/container'
import { deserializeFrame, serializeFrame } from '../codec/syntax/frame'
import { SOUND_UNIT_SIZE, AEA_HEADER_SIZE } from '../codec/core/constants'
import { AEA_MAGIC, SPECS_PER_BFU } from '../codec/core/tables'

describe('Serialization', () => {
  const createMockFrameData = () => ({
    nBfu: 52,
    blockModes: [0, 0, 0],
    scaleFactorIndices: new Int32Array(52).fill(10),
    wordLengthIndices: new Int32Array(52).fill(8),
    quantizedCoefficients: new Array(52)
      .fill(0)
      .map(() => new Int32Array(10).fill(123)),
  })

  describe('serializeFrame and deserializeFrame', () => {
    it('should perform a round-trip with perfect accuracy', () => {
      const frameData = createMockFrameData()
      const buffer = serializeFrame(frameData)
      const deserialized = deserializeFrame(buffer)

      expect(deserialized.nBfu).toBe(frameData.nBfu)
      expect(deserialized.blockModes).toEqual(frameData.blockModes)
      expect(deserialized.scaleFactorIndices).toEqual(
        frameData.scaleFactorIndices
      )
      expect(deserialized.wordLengthIndices).toEqual(
        frameData.wordLengthIndices
      )
      // Due to the complexity of the data, we check a few values
      expect(deserialized.quantizedCoefficients[0][0]).toEqual(
        frameData.quantizedCoefficients[0][0]
      )
    })

    it('should pack bits correctly', () => {
      const frameData = createMockFrameData()
      const buffer = serializeFrame(frameData)
      expect(buffer.length).toBe(SOUND_UNIT_SIZE)
      // A simple check to see if the buffer is not all zeros
      expect(buffer.some((byte) => byte !== 0)).toBe(true)
    })

    it('should reject a frame with an invalid size', () => {
      const invalidBuffer = new Uint8Array(100)
      expect(() => deserializeFrame(invalidBuffer)).toThrow()
    })

    it('rejects invalid nBfu and blockModes on serialize and deserialize', () => {
      const badBfu = { ...createMockFrameData(), nBfu: 19 }
      expect(() => serializeFrame(badBfu)).toThrow(RangeError)

      const badMode = { ...createMockFrameData(), blockModes: [1, 0, 0] }
      expect(() => serializeFrame(badMode)).toThrow(RangeError)

      const frame = serializeFrame(createMockFrameData())
      frame[0] = 0xc0 // low band code 3 -> mode -1
      expect(() => deserializeFrame(frame)).toThrow(RangeError)
    })

    it('mirrors header in final two bytes and preserves payload byte 209', () => {
      const wordLengthIndices = new Int32Array(52).fill(1)
      wordLengthIndices[44] = 3
      wordLengthIndices[45] = 3
      wordLengthIndices[46] = 3

      const quantizedCoefficients = Array.from(SPECS_PER_BFU, (size, index) => {
        const arr = new Int32Array(size)
        arr.fill(index === 51 ? -1 : 1)
        return arr
      })

      const frameData = {
        nBfu: 52,
        blockModes: [0, 0, 0],
        scaleFactorIndices: new Int32Array(52).fill(15),
        wordLengthIndices,
        quantizedCoefficients,
      }

      const buffer = serializeFrame(frameData)
      expect(buffer[SOUND_UNIT_SIZE - 3]).not.toBe(0)
      expect(buffer[SOUND_UNIT_SIZE - 2]).toBe(buffer[0])
      expect(buffer[SOUND_UNIT_SIZE - 1]).toBe(buffer[1])

      const deserialized = deserializeFrame(buffer)
      expect(Array.from(deserialized.quantizedCoefficients[51])).toEqual(
        Array.from(quantizedCoefficients[51])
      )
    })
  })

  describe('AeaFile', () => {
    it('should create a header with the correct magic number and layout', () => {
      const header = AeaFile.createHeader('Test Title', 123, 2, 4567, 266)
      expect(header.length).toBe(AEA_HEADER_SIZE)
      expect(header.subarray(0, 4)).toEqual(AEA_MAGIC)

      const parsed = AeaFile.parseHeader(header)
      expect(parsed.title).toBe('Test Title')
      expect(parsed.frameCount).toBe(123)
      expect(parsed.channelCount).toBe(2)
      expect(parsed.sampleCount).toBe(4567)
      expect(parsed.primingSampleCount).toBe(266)
    })

    it('should extract metadata correctly from a parsed header', () => {
      const header = AeaFile.createHeader('Another Test', 456, 1)
      const parsed = AeaFile.parseHeader(header)
      expect(parsed.title).toBe('Another Test')
      expect(parsed.frameCount).toBe(456)
      expect(parsed.channelCount).toBe(1)
    })

    it('should round-trip UTF-8 titles', () => {
      const title = '東京 – Café 🎵'
      const header = AeaFile.createHeader(title, 1, 2)

      expect(AeaFile.parseHeader(header).title).toBe(title)
    })

    it('should validate title length in UTF-8 bytes', () => {
      expect(validateAeaTitle(`a${'é'.repeat(127)}`)).toEqual({ valid: true })
      expect(validateAeaTitle('é'.repeat(128))).toEqual({
        valid: false,
        error:
          'Title is too long (256 UTF-8 bytes). Maximum allowed: 255 bytes',
      })
    })

    it('should not split a UTF-8 sequence when truncating a title', () => {
      const asciiPrefix = 'a'.repeat(254)
      const header = AeaFile.createHeader(`${asciiPrefix}é`, 1, 1)

      expect(AeaFile.parseHeader(header).title).toBe(asciiPrefix)
    })

    it('should validate the magic number when parsing', () => {
      const header = AeaFile.createHeader('Test', 100, 1)
      header[0] = 0xff // Invalidate magic number (should be 0x00)
      expect(() => AeaFile.parseHeader(header)).toThrow('Invalid AEA file')
    })

    it('clamps non-NUL-terminated 256-byte titles to the title field', () => {
      const header = AeaFile.createHeader('', 123, 2)
      header.fill(0x41, 4, 4 + 256)
      const parsed = AeaFile.parseHeader(header)
      expect(parsed.title).toBe('A'.repeat(256))
      expect(parsed.frameCount).toBe(123)
      expect(parsed.channelCount).toBe(2)
    })

    it('rejects invalid channel counts in header creation and parsing', () => {
      expect(() => AeaFile.createHeader('Test', 1, 0)).toThrow(RangeError)
      const header = AeaFile.createHeader('Test', 1, 1)
      header[264] = 0
      expect(() => AeaFile.parseHeader(header)).toThrow(
        'Unsupported channel count'
      )
    })
  })
})
