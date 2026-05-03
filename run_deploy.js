const { exec } = require('child_process');

console.log("Starting convex deploy");
const proc = exec('npx convex deploy', { env: process.env });

proc.stdout.on('data', data => console.log(data.toString()));
proc.stderr.on('data', data => console.error(data.toString()));

proc.on('exit', code => {
  console.log('Exited with code ' + code);
});
