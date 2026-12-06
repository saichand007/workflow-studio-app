import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import HubOutlinedIcon from '@mui/icons-material/HubOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import DesignServicesOutlinedIcon from '@mui/icons-material/DesignServicesOutlined';
import SchemaOutlinedIcon from '@mui/icons-material/SchemaOutlined';
import KeyboardDoubleArrowLeftIcon from '@mui/icons-material/KeyboardDoubleArrowLeft';
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import { CircularProgress, Divider, List, ListItemButton, ListItemIcon, ListItemText, Tooltip } from '@mui/material';
import { Suspense, useEffect, type ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router';
import { navigation } from '../data';
import type { NavItemDto } from '../data/schemas/types';
import { useUiStore } from '../store/uiStore';
import './app.less';

/** Menu icons by the `icon` key used in data/navigation.json */
const NAV_ICONS: Record<NavItemDto['icon'], ReactNode> = {
  accountTree: <AccountTreeOutlinedIcon />,
  hub: <HubOutlinedIcon />,
  designServices: <DesignServicesOutlinedIcon />,
  schema: <SchemaOutlinedIcon />,
  article: <ArticleOutlinedIcon />,
};

function BrandMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 26 26" aria-hidden className="app-brand__mark">
      <rect x="1" y="1" width="24" height="24" rx="7" className="app-brand__bg" />
      <path d="M7.5 9.5 H12 Q13.5 9.5 13.5 11 V15 Q13.5 16.5 15 16.5 H18.5" className="app-brand__line" />
      <circle cx="7.5" cy="9.5" r="2.2" fill="#a5b4fc" />
      <circle cx="18.5" cy="16.5" r="2.2" fill="#86efac" />
    </svg>
  );
}

/** App shell: collapsible side menu (items from data/navigation.json), theme toggle, and the routed page. */
export function AppLayout() {
  const { theme, toggleTheme, navCollapsed, toggleNav } = useUiStore();

  // Theme variables live on <html> so dialogs and menus rendered in portals pick them up too.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <div className={`app-shell${navCollapsed ? ' is-collapsed' : ''}`}>
      <nav className="app-nav" aria-label="Main menu">
        <div className="app-brand">
          <BrandMark />
          <span className="app-brand__name">
            Flowline <span>Studio</span>
          </span>
        </div>

        <List className="app-nav__list" disablePadding>
          {navigation.map((item) => (
            <Tooltip key={item.path} title={navCollapsed ? item.label : ''} placement="right">
              <ListItemButton component={NavLink} to={item.path} className="app-nav__item">
                <ListItemIcon className="app-nav__icon">{NAV_ICONS[item.icon]}</ListItemIcon>
                <ListItemText primary={item.label} secondary={item.hint} className="app-nav__text" />
              </ListItemButton>
            </Tooltip>
          ))}
        </List>

        <div className="app-nav__foot">
          <Divider />
          <ListItemButton onClick={toggleTheme} className="app-nav__item">
            <ListItemIcon className="app-nav__icon">{theme === 'light' ? <DarkModeOutlinedIcon /> : <LightModeOutlinedIcon />}</ListItemIcon>
            <ListItemText primary={theme === 'light' ? 'Dark mode' : 'Light mode'} className="app-nav__text" />
          </ListItemButton>
          <ListItemButton onClick={toggleNav} className="app-nav__item">
            <ListItemIcon className="app-nav__icon">{navCollapsed ? <KeyboardDoubleArrowRightIcon /> : <KeyboardDoubleArrowLeftIcon />}</ListItemIcon>
            <ListItemText primary="Collapse menu" className="app-nav__text" />
          </ListItemButton>
        </div>
      </nav>

      <main className="app-main">
        <Suspense
          fallback={
            <div className="app-loading">
              <CircularProgress size={28} />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
