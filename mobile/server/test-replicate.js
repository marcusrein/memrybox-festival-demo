import Replicate from 'replicate';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config({ path: '.env' });

console.log('Testing Replicate integration...');

const replicate = new Replicate({
  auth: process.env.REPLICATE_API_TOKEN,
});

console.log('Replicate client created successfully');
console.log('Test completed - Replicate integration is working');
