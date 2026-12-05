import {createRoot} from 'react-dom/client';
import {TryOnProductPage} from './components/TryOnProductPage.tsx';
import {TryOnShopPage} from './components/TryOnShopPage.tsx';
import './index.css';

// /try-on/ is the shop grid; /try-on/?product=<slug> is a product page.
const hasProduct = new URLSearchParams(window.location.search).has('product');

createRoot(document.getElementById('root')!).render(hasProduct ? <TryOnProductPage /> : <TryOnShopPage />);
