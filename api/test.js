export default function handler(req, res) {
  res.status(200).json({ 
    message: "Vercel Functions are WORKING!",
    time: new Date().toISOString()
  });
}
