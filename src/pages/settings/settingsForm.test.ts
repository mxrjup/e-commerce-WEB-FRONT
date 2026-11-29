import { describe, expect, it } from 'vitest'
import { formOf, validate, type StoreSettings } from './settingsForm'

const settings = {
  storeName: 'log', contactEmail: 'contact@log.test', contactPhone: null, supportHours: null, postalAddress: null,
  companyName: 'log SAS', siret: null, vatNumber: null, legalNotice: null, termsUrl: null, privacyPolicyUrl: null,
  standardShippingFee: 4.99, expressShippingFee: 9.99, freeShippingThreshold: 50, minimumOrderAmount: 10, currency: 'EUR',
} as unknown as StoreSettings

describe('the shop phone number (bug 1 of the final test)', () => {
  it('accepts an empty field and the usual French ways of writing a number', () => {
    for (const phone of ['', '04 67 00 00 00', '+33 4.67.00.00.00', '(04) 67-00-00-00']) {
      expect(validate({ ...formOf(settings), contactPhone: phone }).contactPhone).toBeUndefined()
    }
  })

  it('refuses text and numbers that are too short', () => {
    for (const phone of ['abc', '04 67', '0467000000 poste 2']) {
      expect(validate({ ...formOf(settings), contactPhone: phone }).contactPhone).toMatch(/numéro de téléphone/)
    }
  })
})
