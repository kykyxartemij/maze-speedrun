import nextConfig from 'eslint-config-next';
import reactDoctor from 'eslint-plugin-react-doctor';

// ==== Config ====

const eslintConfig = [
  ...nextConfig,
  reactDoctor.configs.next,
  {
    ignores: ['.next/**', 'out/**', 'node_modules/**', 'next-env.d.ts'],
  },
];

export default eslintConfig;
