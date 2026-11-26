const Razorpay = require('/opt/shree-backend/node_modules/razorpay');
const rzp = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

async function run() {
  try {
    const order = await rzp.orders.create({
      amount: 100,
      currency: 'INR',
      receipt: 'test_live_rcpt_' + Date.now().toString(36)
    });
    console.log('SUCCESS! ORDER CREATED:', JSON.stringify(order, null, 2));
  } catch (err) {
    console.error('ERROR:', err);
  }
}
run();
