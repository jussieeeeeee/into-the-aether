import React, { useState, useEffect } from 'react';
import { ItemCatalogue } from './ItemCatalogue';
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
import enemyIcon from '../assets/iconstoolbar/enemy.png';
import doorIcon  from '../assets/iconstoolbar/door.png';
import lightIcon from '../assets/iconstoolbar/light.png';
import handIcon  from '../assets/iconstoolbar/hand.png';
import paintIcon from '../assets/iconstoolbar/paint.png';
import wallIcon from '../assets/iconstoolbar/wall.png';
import tokenIcon from '../assets/iconstoolbar/token.png';
import terrainIcon from '../assets/iconstoolbar/terrain.png';
import shopbackIcon from '../assets/icons/shopback.png';




const SHORT_TOOL_HINTS: Record<ToolType, string[]> = {
  hand: ['Click: open/close doors, Right click: Remove, Drag: Move items & Pan, Alt+Click to rotate some items'],
  token: ['Place players'],
  enemy: ['Place enemies'],
  wall: ['Drag: draw walls', 'Connect walls to make rooms', 'Drag endpoints: move walls'],
  door: ['Tap on wall to place door'],
  light: ['Place lights'],
  paint: ['Paint floor and change floor texture'],
  terrain: ['Drag: raise terrain, Shift+Drag: lower terrain, Alt/option + drag: flatten terrain'],
  item: ['Select & place', 'Drag to canvas', 'Rotate: alt+click'],
  eraser: ['Erase: click'],
  tree: ['Place trees'],
  decoration: ['Place decor'],
};







// import decoration/tree icons as needed
const ICONS: Record<string, string> = {
  chest: chestIcon,
  wall: wallIcon,
  token: tokenIcon,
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
  enemy: enemyIcon,
  door: doorIcon,
  light: lightIcon,
  hand: handIcon,
  paint: paintIcon,
  terrain: terrainIcon,
  shopback: shopbackIcon,
};

export type ToolType = 'token' | 'wall' | 'door' | 'light' | 'eraser' | 'hand' | 'enemy' | 'item' | 'tree' | 'decoration' | 'paint' | 'terrain';
interface ToolbarProps {
  selectedTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  selectedItemType: string;
  onSelectItemType: (itemType: string) => void;
}

const Toolbar: React.FC<ToolbarProps> = ({ selectedTool, onSelectTool, selectedItemType, onSelectItemType }) => {
  const [showHint, setShowHint] = useState(true);
  useEffect(() => {
    setShowHint(true);
    const timer = setTimeout(() => setShowHint(false), 5000);
    return () => clearTimeout(timer);
  }, [selectedTool]);
  const tools: { type: ToolType; icon: string; alt: string }[] = [
    { type: 'hand', icon: handIcon, alt: 'Hand' },
    { type: 'token', icon: tokenIcon, alt: 'Token' },
    { type: 'enemy', icon: enemyIcon, alt: 'Enemy' },
    { type: 'wall', icon: wallIcon, alt: 'Wall' },
    { type: 'door', icon: doorIcon, alt: 'Door' },
    { type: 'light', icon: lightIcon, alt: 'Light' },
    { type: 'paint', icon: paintIcon, alt: 'Paint' },
    { type: 'terrain', icon: terrainIcon, alt: 'Terrain'},
    { type: 'item', icon: chestIcon, alt: 'Item' },
  ];

  return (
    <>
      <div style={{
        display: 'flex',
        width: '90vw',
        maxWidth: '600px',
        flexWrap: 'nowrap',
        alignItems: 'center',
        overflowX: 'auto',
        gap: '2px',
        padding: '0px',
        color: 'transparent',
        borderRadius: '8px',
        boxShadow: '0 4px 8px transparent'
      }}>
        {tools.map((tool) => {
          return (
            <div
              key={tool.type}
              style={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center'
              }}
            >
              {tool.type === 'item' ? (
                <ItemCatalogue
                  selectedItemType={selectedItemType}
                  onSelect={(type) => { onSelectItemType(type); onSelectTool('item'); }}
                >
                  <button
                    style={{
                      fontSize: '0px',
                      padding: '0px',
                      flex: '1 1 0',
                      border: selectedTool === 'item'
                        ? '2px solid #cfa75f'
                        : '2px solid #8b5a2b',
                      background: selectedTool === 'item'
                        ? '#f6e7b4'
                        : '#e2c792',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      boxShadow: 'inset 0 0 4px rgba(0,0,0,0.3)',
                    }}
                  >
                    <img
                      src={selectedItemType && ICONS[selectedItemType]
                        ? ICONS[selectedItemType]
                        : tool.icon}
                      alt={tool.alt}
                      style={{ width: '100%', height: 'auto', backgroundColor: 'transparent' }}
                    />
                  </button>
                </ItemCatalogue>
              ) : (
                <button
                  onClick={() => onSelectTool(tool.type)}
                  style={{
                    fontSize: '0px',
                    padding: '0px',
                    flex: '1 1 0',
                    border: tool.type === selectedTool ? '2px solid #cfa75f' : '2px solid #8b5a2b',
                    background: tool.type === selectedTool ? '#f6e7b4' : '#e2c792',
                    borderRadius: '6px',
                    color: '#3e2a1e',
                    cursor: 'pointer',
                    boxShadow: 'inset 0 4 8px rgba(0,0,0,0.3)',
                  }}
                >
                  <img src={tool.icon} alt={tool.alt} style={{ width: '100%', height: 'auto', backgroundColor: 'transparent' }} />
                </button>
              )}
              {tool.type === selectedTool && (
                <div style={{
                  position: 'fixed',
                  bottom: '90%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  backgroundColor: 'rgba(250,250,250,0.0)',
                  color: '#fff',
                  padding: '4px 6px',
                  borderRadius: '4px',
                  fontSize: '15px',
                  whiteSpace: 'nowrap',
                  zIndex: 10,
                  transition: 'opacity 0.5s ease',
                  opacity: showHint ? 1 : 0,
                  pointerEvents: showHint ? 'auto' : 'none',
                }}>
                  {SHORT_TOOL_HINTS[tool.type].join(' • ')}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
};

export default Toolbar;