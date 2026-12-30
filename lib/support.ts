// Buy Me a Coffee: voluntary donations, nothing given in return (client-safe).
const COFFEE_ID = 'locreport'

export const COFFEE_URL = `https://buymeacoffee.com/${COFFEE_ID}`

/** The page BMC's own widget script loads into its iframe, with the owner's widget settings. */
export const COFFEE_WIDGET_URL = `https://www.buymeacoffee.com/widget/page/${COFFEE_ID}?${new URLSearchParams({
  description: 'Support me on Buy me a coffee!',
  color: '#5F7FFF',
})}`
