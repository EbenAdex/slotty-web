import { Global, Module } from '@nestjs/common';
import { PaymentProvider } from './payment-provider';
import { PaystackProvider } from './paystack.provider';

/** Swap the adapter here (or by configuration) to change payment providers. */
@Global()
@Module({
  providers: [PaystackProvider, { provide: PaymentProvider, useExisting: PaystackProvider }],
  exports: [PaymentProvider],
})
export class PaymentProviderModule {}
