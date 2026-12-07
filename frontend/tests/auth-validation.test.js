import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registrationError } from '../src/authValidation.js'

test('registration validation mirrors required backend password rules', () => {
  assert.equal(
    registrationError('Example User', 'exampleuser@example.test', 'ExampleUser123!'),
    'Password must contain not contain your email name.',
  )
  assert.equal(
    registrationError('Example User', 'person@example.test', 'Password!!!'),
    'Password must contain at least one number.',
  )
  assert.equal(
    registrationError('Example User', 'person@example.test', 'password123'),
    'Password must contain not be a commonly used password.',
  )
  assert.equal(
    registrationError('Example User', 'person@example.test', 'SecurePass987!'),
    '',
  )
})
