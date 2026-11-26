require('../../scripts/generate-launcher-assets')().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
