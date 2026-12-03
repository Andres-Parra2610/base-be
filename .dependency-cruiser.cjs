// Architecture rules. Run with: pnpm lint:deps
// See ARCHITECTURE.md for the reasoning behind each rule.
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      comment: 'Circular imports make modules impossible to reason about and break Nest DI order.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'shared-not-to-modules',
      comment: 'shared/ is the kernel every module uses; it must never depend on a module.',
      severity: 'error',
      from: { path: '^src/shared/' },
      to: { path: '^src/modules/' },
    },
    {
      name: 'domain-is-pure',
      comment: 'A domain only uses its own domain and the shared domain/utils.',
      severity: 'error',
      from: { path: '^src/modules/([^/]+)/domain/' },
      to: {
        path: '^src/',
        pathNot: ['^src/modules/$1/domain/', '^src/shared/(domain|utils)/'],
      },
    },
    {
      name: 'domain-without-frameworks',
      comment: 'No Nest, ORM or validation libraries inside the domain.',
      severity: 'error',
      from: { path: '^src/(modules/[^/]+|shared)/domain/' },
      to: { path: 'node_modules/(@nestjs|typeorm|class-validator|class-transformer|firebase-admin|@google-cloud)/' },
    },
    {
      name: 'application-not-to-infrastructure',
      comment: 'Use cases talk to ports (domain), never to adapters.',
      severity: 'error',
      from: { path: '^src/(modules/[^/]+|shared)/application/' },
      to: { path: '^src/(modules/[^/]+|shared)/infrastructure/' },
    },
    {
      name: 'modules-only-through-index',
      comment: "Another module is used only through its public API (modules/<name>/index.ts).",
      severity: 'error',
      from: { path: '^src/modules/([^/]+)/' },
      to: {
        path: '^src/modules/',
        pathNot: ['^src/modules/$1/', '^src/modules/[^/]+/index\\.ts$'],
      },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '^src/metadata\\.ts$' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
  },
};
