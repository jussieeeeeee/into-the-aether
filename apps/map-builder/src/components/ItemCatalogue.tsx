import React, { useState, useRef, useEffect } from 'react';
import ReactDOM from 'react-dom';
import chestIcon from '../assets/icons/chest.png';
import bedIcon from '../assets/icons/bed.png';
import tableIcon from '../assets/icons/table.png';
import chairIcon from '../assets/icons/chair.png';
import bushIcon from '../assets/icons/bush.png';
import treeIcon from '../assets/icons/tree.png';
import rockIcon from '../assets/icons/rock.png';
import mushroomIcon from '../assets/icons/mushroom.png';
import bone1Icon from '../assets/icons/bone1.png';
import bone2Icon from '../assets/icons/bone2.png';
import cactusIcon from '../assets/icons/cactus.png';
import barIcon from '../assets/icons/bar.png';
import rugIcon from '../assets/icons/rug.png';
import barrelIcon from '../assets/icons/barrel.png';
import columnIcon from '../assets/icons/column.png';
import pillarIcon from '../assets/icons/pillar.png';
import bookshelfIcon from '../assets/icons/bookshelf.png';
import campfireonIcon from '../assets/icons/campfireon.png';
import statueIcon from '../assets/icons/statue.png';
import shopbackIcon from '../assets/icons/shopback.png';
import { useAuth } from '../contexts/AuthContext';

import catalogueTexture from '../assets/ui/catalogue-bg.png';

// Load sticker icons dynamically
const stickerContext = (require as any).context('../assets/stickers', false, /\.(png|jpe?g|svg)$/);
const stickerIcons: Record<string, string> = stickerContext.keys().reduce((icons: Record<string, string>, key: string) => {
  const name = key.replace('./', '').replace(/\.(png|jpe?g|svg)$/, '');
  const url = stickerContext(key);
  icons[name] = (url as any).default || url;
  return icons;
}, {} as Record<string, string>);
const STICKER_TYPES = Object.keys(stickerIcons) as Array<keyof typeof stickerIcons>;




// …and your other icons

export const CATEGORIES = {
  Furniture: ['chest','bed','table','chair','bar','rug','barrel','column','pillar','bookshelf','statue','shopback',] as const,
  Decorations: ['mushroom', 'rock', 'bush', 'bone1', 'bone2', 'cactus', 'campfireon'] as const,
  Trees: ['tree'] as const,
  Stickers: STICKER_TYPES,
};
type Cat = keyof typeof CATEGORIES;

interface ItemCatalogueProps {
  selectedItemType: string;
  onSelect: (type: string) => void;
  children?: React.ReactElement<any>;
}

export const ItemCatalogue: React.FC<ItemCatalogueProps> = ({ selectedItemType, onSelect, children }) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Cat>('Furniture');
  const containerRef = useRef<HTMLDivElement>(null);
  // Close catalogue when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const { subscription } = useAuth();
  const BASIC_ITEMS = ['chest', 'bed', 'tree', 'bush', 'table', 'chair'] as const;
  const displayItems = (CATEGORIES[tab] as readonly string[]).filter(type =>
    subscription || BASIC_ITEMS.includes(type as typeof BASIC_ITEMS[number])  );

  const ICONS: Record<string, string> = {
    chest: chestIcon,
    bed: bedIcon,
    table: tableIcon,
    chair: chairIcon,
    mushroom: mushroomIcon,
    rock: rockIcon,
    bush: bushIcon,
    tree: treeIcon,
    bone1: bone1Icon,
    bone2: bone2Icon,
    cactus: cactusIcon,
    bar: barIcon,
    rug: rugIcon,
    barrel: barrelIcon,
    column: columnIcon,
    pillar: pillarIcon,
    bookshelf: bookshelfIcon,
    campfireon: campfireonIcon,
    statue: statueIcon,
    shopback: shopbackIcon,
    // include stickers
    ...stickerIcons,
  };

  return (
    <>
  {children ? (
    React.cloneElement(children, {
      onClick: () => setOpen(o => !o)
    })
  ) : (
    <button onClick={() => setOpen(o => !o)} style={{ padding: 0, backgroundColor: 'transparent', border: 'none' }}>
      <img 
        src={ICONS[selectedItemType]} 
        alt={selectedItemType || 'Catalogue'} 
        width={60} 
      />
    </button>
  )}

      {open && ReactDOM.createPortal(
        <>
          <style>{`
            .item-catalogue-container {
              scrollbar-width: none;        /* Firefox */
              -ms-overflow-style: none;     /* IE and Edge */
            }
            .item-catalogue-container::-webkit-scrollbar {
              width: 0;
              height: 0;
            }
          `}</style>
          <div style={{
            position: 'fixed',
            top: 'calc(50% - 35vh)',  // aligns above the catalogue vertically, pushed further up
            left: 0,
            width: '20vh',
            padding: '8px',
            textAlign: 'center',
            color: '#fff',
            fontSize: '14px',
            background: 'rgba(0,0,0,0.5)',
            zIndex: 1001,
            boxSizing: 'border-box'
          }}>
            Drag and drop items.
          </div>
          <div
            ref={containerRef}
            className="item-catalogue-container"
            style={{
              position: 'fixed',
              top: '50%',
              left: '0',
              transform: 'translateY(-50%)',
              width: '20vh',
              minHeight: '60%',
              maxHeight: '60vh',
              overflowY: 'auto',
              maxWidth: '90vw',
              /* Layered gradient (3 stops) over a texture */
              backgroundImage: [
                'linear-gradient(to right, rgba(255,255,255,0.1) 61%, rgba(0,0,0,0.3) 63%, rgba(255,255,255,0.1) 65%)',
                `url(${catalogueTexture})`
              ].join(', '),
              backgroundSize: 'cover',
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'center',
              backgroundBlendMode: 'overlay',
              border: '1px solid #aaa',
              display: 'flex',
              boxShadow: '0 0 8px rgba(0,0,0,0.2)',
              zIndex: 1000
            }}>
          {/* Sidebar tabs */}
          <div style={{ width: 100, borderRight: '1px solid #000' }}>
            {Object.keys(CATEGORIES).map(cat => (
              <div
                key={cat}
                onClick={() => setTab(cat as Cat)}
                style={{
                  padding: 8,
                  cursor: 'pointer',
                  background: tab === cat ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.2)',
                  color: '#fff',
                  fontSize: '14px'
                }}
              >
                {cat}
              </div>
            ))}
          </div>

          {/* Thumbnails grid */}
          <div style={{
            flex: 1,
            padding: 4,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, 64px)',
            gridAutoRows: '64px',
            gap: '4px',
            justifyContent: 'start',
            alignContent: 'start'
          }}>
            {displayItems.map(type => (
              <div
                draggable={true}
                onDragStart={e => {
                  // Store the item type for drop
                  e.dataTransfer.setData('application/x-item', type);
                  // Use the thumbnail image as the drag preview
                  const imgEl = e.currentTarget.querySelector('img');
                  if (imgEl instanceof HTMLImageElement) {
                    // Center the drag image at the cursor
                    const offsetX = imgEl.width / 2;
                    const offsetY = imgEl.height / 2;
                    e.dataTransfer.setDragImage(imgEl, offsetX, offsetY);
                  }
                }}
                key={type}
                onClick={() => { onSelect(type); setOpen(false); }}
                onContextMenu={e => e.preventDefault()}
                style={{
                  border: selectedItemType === type
                    ? '0px solid #333'
                    : '0px solid transparent',
                  borderRadius: 4,
                  padding: 0,
                  textAlign: 'center',
                  cursor: 'pointer'
                }}
              >
                <img
                  src={ICONS[type]}
                  alt={type}
                  width={60}
                  height={60}
                  style={({
                    touchAction: 'none',
                    userSelect: 'none',
                    WebkitUserDrag: 'none',
                    WebkitTouchCallout: 'none',
                    objectFit: 'contain',
                    objectPosition: 'center',
                  } as React.CSSProperties)}
                  onContextMenu={e => e.preventDefault()}
                />
                <div style={{ fontSize: 0, marginTop: 2, color: '#fff' }}>{type}</div>
              </div>
            ))}
          </div>
          </div>
        </>,
        document.body
      )}
    </>
  );
};