import Stripe from 'stripe';
import config from '../../config';

export const stripe = new Stripe(config.stripe?.stripe_api_secret as string, {
  apiVersion: "2026-12-16.endive",
  typescript: true,
});

interface IPayload {
  products: {
    amount: number;
    name: string;
    description?: string
    images: string[]
    quantity: number;
  }[];
  // customerId: string;
  paymentId: string;
  user_email ?: string;
}

export const createCheckoutSession = async (payload: IPayload) => {

  const paymentGatewayData = await stripe.checkout.sessions.create({
    line_items: payload?.products?.map(prod => ({
      price_data: {
        currency: 'usd',
        product_data: {
          name: prod?.name,
          description: prod?.description,
          images: prod?.images
        },
        unit_amount: Math.round(prod?.amount * 100),
      },
      quantity: prod?.quantity,
    })),

    customer_email: payload?.user_email ?? undefined,

    // the API is mounted at /api/v1 on BASE_URL (this server's public origin)
    success_url: `${config.BASE_URL}/api/v1/payments/confirm-payment?sessionId={CHECKOUT_SESSION_ID}`,

    // ties the session to our payment: confirm-payment reads the payment from the session, never from the URL
    client_reference_id: payload.paymentId,
    metadata: { paymentId: payload.paymentId },

    cancel_url: `${config?.BASE_URL}${config?.cancel_url}`,

    mode: 'payment',
    payment_intent_data: {
      transfer_group: `order_${payload.paymentId}`,
    },
    invoice_creation: {
      enabled: true,
    },
  });

  return paymentGatewayData;
};
