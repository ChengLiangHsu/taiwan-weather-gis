try {
  await import('node:sqlite');
} catch {
  console.error(`目前 Node.js ${process.version} 無法使用 node:sqlite。請切換到 Node.js 22.13+（例如先執行 nvm use 26），再重新執行命令。`);
  process.exit(1);
}
