import assert from 'node:assert/strict'
import test from 'node:test'
import { raceTime } from '../src/raceTime.ts'

test('the clock counts completed hundredths and rolls seconds into unpadded minutes', () => {
  assert.equal(raceTime(0), '0:00.00')
  assert.equal(raceTime(1), '0:00.01')
  assert.equal(raceTime(59), '0:00.98')
  assert.equal(raceTime(60), '0:01.00')
  assert.equal(raceTime(3599), '0:59.98')
  assert.equal(raceTime(3600), '1:00.00')
  assert.equal(raceTime(36000 + 5 * 60 + 30), '10:05.50')
  assert.equal(raceTime(360000), '100:00.00')
})
