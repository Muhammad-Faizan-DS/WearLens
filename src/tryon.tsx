import {createRoot} from 'react-dom/client';
import {TryOnProductPage} from './components/TryOnProductPage.tsx';
import {TryOnShopPage} from './components/TryOnShopPage.tsx';
import {MyLooksPage} from './components/MyLooksPage.tsx';
import './index.css';

// /try-on/ is the shop grid, /try-on/?product=<slug> a product page and
// /try-on/?view=looks the My Looks gallery.
const params = new URLSearchParams(window.location.search);
const page = params.get('view') === 'looks' ? <MyLooksPage /> : params.has('product') ? <TryOnProductPage /> : <TryOnShopPage />;

createRoot(document.getElementById('root')!).render(page);
