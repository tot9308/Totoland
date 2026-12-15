const fs = require('fs');
const content = fs.readFileSync('components/SyncModal.tsx', 'utf8');
const lines = content.split('\n');

let depth = 0;
let inString = false;
let inTemplate = false;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  for (let j = 0; j < line.length; j++) {
    const c = line[j];
    const next = line[j+1];
    
    if (!inString && !inTemplate) {
      if (c === '"' && next !== '"') {
        inString = true;
      } else if (c === '"' && next === '"') {
        j++;
      } else if (c === '`') {
        inTemplate = true;
      } else if (c === '{') {
        depth++;
      } else if (c === '}') {
        depth--;
        if (depth < 0) {
          console.log('ERROR: Llave de cierre sin apertura en línea', i+1, ':', JSON.stringify(line));
          process.exit(1);
        }
      }
    } else if (inString) {
      if (c === '\\') { j++; }
      else if (c === '"') { inString = false; }
    } else if (inTemplate) {
      if (c === '\\') { j++; }
      else if (c === '`') { inTemplate = false; }
    }
  }
}

console.log('Profundidad final:', depth);
console.log('Total líneas:', lines.length);
console.log('Últimas 5 líneas:');
for (let i = Math.max(0, lines.length - 5); i < lines.length; i++) {
  console.log((i+1) + ': ' + lines[i]);
}
if (depth === 0) {
  console.log('BALANCE DE LLAVES: OK');
}