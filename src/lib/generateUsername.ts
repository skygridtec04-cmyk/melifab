const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const SECOND_CHARS = ['A', 'B', 'C', 'D'];

export function generateUsername(): string {
  let result = 'S';
  result += SECOND_CHARS[Math.floor(Math.random() * SECOND_CHARS.length)];
  for (let i = 2; i < 56; i++) {
    result += CHARS[Math.floor(Math.random() * CHARS.length)];
  }
  return result;
}
