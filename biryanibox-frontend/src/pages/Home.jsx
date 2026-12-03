import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ShoppingBag, X } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, useCart, useOrders } from '../context/useContextHooks';
import LandingNavbar from '../components/landing/LandingNavbar';
import ScrollytellingStage from '../components/landing/ScrollytellingStage';
import IngredientsSection from '../components/landing/IngredientsSection';
import CraftSection from '../components/landing/CraftSection';
import MenuSection from '../components/landing/MenuSection';
import QrAccessSection from '../components/landing/QrAccessSection';
import ContactSection from '../components/landing/ContactSection';
import LandingFooter from '../components/landing/LandingFooter';
import '../styles/landing.css';

function useLandingBodyClass() {
  useEffect(() => {
    document.documentElement.classList.add('bb-landing-body');
    document.body.classList.add('bb-landing-body');
    return () => {
      document.documentElement.classList.remove('bb-landing-body');
      document.body.classList.remove('bb-landing-body');
    };
  }, []);
}

function PreviousOrderPopup({ lastOrder, secondsLeft, onAccept, onDismiss }) {
  if (!lastOrder) return null;
  const items = lastOrder.items || [];
  const preview = items
    .slice(0, 3)
    .map((i) => i.name || i.item_name)
    .filter(Boolean);
  const progressPct = Math.max(0, Math.min(100, (secondsLeft / 60) * 100));

  return (
    <aside className="bb-prev-order-popup" aria-label="Reorder previous meal">
      <div className="bb-prev-order-progress" style={{ width: `${progressPct}%` }} />
      <div className="bb-prev-order-body">
        <div className="bb-prev-order-head">
          <div>
            <span className="bb-eyebrow" style={{ marginBottom: 4 }}>
              WELCOME BACK
            </span>
            <h3 className="bb-prev-order-title">Order Again?</h3>
            <p className="bb-prev-order-items">
              {preview.join(' · ')}
              {items.length > 3 ? ` +${items.length - 3} more` : ''}
            </p>
          </div>
          <span className="bb-prev-order-timer">{secondsLeft}s</span>
        </div>

        <div className="bb-prev-order-actions">
          <button type="button" className="bb-btn-primary" onClick={onAccept} style={{ flex: 1 }}>
            <ShoppingBag size={14} />
            <span>Add &amp; Continue</span>
          </button>
          <button type="button" className="bb-btn-secondary" onClick={onDismiss} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      </div>
    </aside>
  );
}

function TableMenuView({ tableParam }) {
  const { cart, tableNumber, setTableNumber, total } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    if (tableParam && tableParam !== tableNumber) {
      setTableNumber(tableParam);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableParam]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  const itemCount = cart.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const tableLabel = (() => {
    const v = String(tableParam || '').trim();
    const n = parseInt(v, 10);
    return !Number.isNaN(n) && String(n) === v ? `Table ${n}` : v || 'Table';
  })();

  const scrollToSection = (sectionId) => {
    if (sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="bb-app">
      <LandingNavbar forceVisible onScrollToSection={scrollToSection} />

      <div className="bb-table-banner">
        <div className="bb-table-banner-inner">
          <div className="bb-table-status">
            <span className="bb-table-dot" />
            <span>{tableLabel}</span>
            <span className="bb-table-sub">Dine-in · Scan &amp; Order</span>
          </div>
          <button
            type="button"
            className="bb-bag-pill"
            onClick={() => navigate('/')}
          >
            Full Landing Page
          </button>
        </div>
      </div>

      <main>
        <MenuSection />
      </main>

      <LandingFooter onScrollToSection={scrollToSection} />

      {itemCount > 0 && (
        <button
          type="button"
          className="bb-table-float-cart"
          onClick={() => navigate('/cart')}
        >
          <ShoppingBag size={17} />
          <span>
            {itemCount} {itemCount === 1 ? 'item' : 'items'} · ₹{Number.isInteger(total) ? total : total.toFixed(2)}
          </span>
          <ArrowRight size={15} />
        </button>
      )}
    </div>
  );
}

export default function Home() {
  useLandingBodyClass();

  const { cart, addToCart } = useCart();
  const { user } = useAuth();
  const { menu, orders } = useOrders();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const scannedTable = searchParams.get('table');

  const [showPrevOrderPopup, setShowPrevOrderPopup] = useState(false);
  const [prevOrder, setPrevOrder] = useState(null);
  const [popupSecondsLeft, setPopupSecondsLeft] = useState(60);
  const popupDismissedRef = useRef(false);
  const autoHideTimerRef = useRef(null);
  const countdownRef = useRef(null);

  useEffect(() => {
    if (!user || popupDismissedRef.current) return;
    const showTimer = setTimeout(() => {
      try {
        const paidOrders = (orders || []).filter(
          (o) => o.status === 'paid' || o.status === 'served' || o.status === 'completed'
        );
        if (paidOrders.length > 0 && paidOrders[0].items?.length > 0) {
          setPrevOrder(paidOrders[0]);
          setShowPrevOrderPopup(true);
          setPopupSecondsLeft(60);

          autoHideTimerRef.current = setTimeout(() => {
            setShowPrevOrderPopup(false);
          }, 60000);

          let secs = 60;
          countdownRef.current = setInterval(() => {
            secs -= 1;
            setPopupSecondsLeft(secs);
            if (secs <= 0) clearInterval(countdownRef.current);
          }, 1000);
        }
      } catch {
        // Ignore unexpected order data shapes
      }
    }, 1500);

    return () => {
      clearTimeout(showTimer);
      clearTimeout(autoHideTimerRef.current);
      clearInterval(countdownRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAcceptPrevOrder = () => {
    if (!prevOrder?.items) return;
    clearTimeout(autoHideTimerRef.current);
    clearInterval(countdownRef.current);
    prevOrder.items.forEach((item) => {
      const menuItemId = item.menu_item_id || item.menu_item || item._id || item.id;
      addToCart({
        id: menuItemId,
        _id: menuItemId,
        name: item.name || item.item_name || 'Item',
        price: item.price || item.unit_price || 0,
        category: item.category || '',
        image_url: item.image_url || item.image || '',
        image: item.image || item.image_url || '',
      });
    });
    setShowPrevOrderPopup(false);
    navigate('/cart');
  };

  const handleDismissPopup = () => {
    clearTimeout(autoHideTimerRef.current);
    clearInterval(countdownRef.current);
    popupDismissedRef.current = true;
    setShowPrevOrderPopup(false);
  };

  const scrollToSection = (sectionId) => {
    if (sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleHeroOrderNow = () => {
    if (cart.length > 0) {
      navigate('/cart');
      return;
    }
    const signature =
      menu.find(
        (item) =>
          (item.is_available ?? item.available ?? true) &&
          /chicken.*biryani/i.test(item.name || '')
      ) ||
      menu.find((item) => item.is_available ?? item.available ?? true);

    if (signature) {
      const id = signature._id || signature.id;
      addToCart({
        id,
        _id: id,
        name: signature.name,
        category: signature.category,
        price: Number(signature.price || 0),
        image: signature.image,
        image_url: signature.image_url,
      });
      navigate('/cart');
      return;
    }
    scrollToSection('menu');
  };

  if (scannedTable) {
    return <TableMenuView tableParam={scannedTable} />;
  }

  return (
    <div className="bb-app">
      <LandingNavbar onScrollToSection={scrollToSection} />

      {showPrevOrderPopup && (
        <PreviousOrderPopup
          lastOrder={prevOrder}
          secondsLeft={popupSecondsLeft}
          onAccept={handleAcceptPrevOrder}
          onDismiss={handleDismissPopup}
        />
      )}

      <main>
        <ScrollytellingStage
          onOrderNow={handleHeroOrderNow}
          onExploreMenu={() => scrollToSection('menu')}
        />

        <IngredientsSection />
        <CraftSection onOrderNow={() => scrollToSection('menu')} />
        <MenuSection />
        <QrAccessSection />
        <ContactSection />
      </main>

      <LandingFooter onScrollToSection={scrollToSection} />
    </div>
  );
}
