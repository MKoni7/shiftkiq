import type { Preview } from '@storybook/react'
import { withThemeByDataAttribute } from '@storybook/addon-themes'
import '../src/styles/index.css'

const preview: Preview = {
  parameters: {
    layout: 'padded',
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    backgrounds: { disable: true },
    viewport: {
      viewports: {
        phone: { name: 'Phone 390', styles: { width: '390px', height: '844px' } },
        laptop: { name: 'Laptop 1280', styles: { width: '1280px', height: '900px' } },
        desktop: { name: 'Desktop 1440', styles: { width: '1440px', height: '1000px' } },
      },
    },
    options: {
      storySort: { order: ['Introduction', 'Foundations', 'Components', 'Screens', 'Deprecated'] },
    },
  },
  decorators: [
    withThemeByDataAttribute({
      themes: { light: 'light', dark: 'dark' },
      defaultTheme: 'light',
      attributeName: 'data-theme',
      parentSelector: 'html',
    }),
  ],
}
export default preview
