'use client';

import React, { useState } from 'react';
import ProductCard from '@/components/ui/ProductCard';
import type { Product } from '@/types/product';

const IMG = '/medidas1@2x.webp';

const base = {
  category: 'Casacas',
  action_text: 'Consultar',
  description: '',
  care_instructions: null,
  material: null,
  is_featured: false,
};

const products: Product[] = [
  {
    ...base,
    id: 'p1',
    name: 'Conjunto San Martin',
    status: 'Disponible',
    color_name: 'Blanco',
    color_hex_codes: ['#ffffff', '#00ffff'],
    color_variants: [
      { hex: '#ffffff', name: 'Blanco', image: IMG },
      { hex: '#00ffff', name: 'Celeste', image: IMG },
    ],
    image_url: IMG,
    sizes: ['XS', 'S', 'M', 'L'],
    tags: ['Varón', 'Disponible'],
  },
  {
    ...base,
    id: 'p2',
    name: 'Chaqueta Doble Corte con bordado personalizado',
    status: 'Disponible',
    color_name: 'Blanco',
    color_hex_codes: ['#ffffff', '#00ffff', '#1a1a1a', '#87ceeb', '#800020'],
    color_variants: [
      { hex: '#ffffff', name: 'Blanco', image: IMG },
      { hex: '#00ffff', name: 'Celeste', image: IMG },
      { hex: '#1a1a1a', name: 'Negro', image: IMG },
      { hex: '#87ceeb', name: 'Azul', image: IMG },
      { hex: '#800020', name: 'Vino', image: IMG },
    ],
    image_url: IMG,
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    tags: ['Mujer', 'Nuevo', 'Disponible'],
  },
  {
    ...base,
    id: 'p3',
    name: 'Buzo cargo',
    status: 'Agotado',
    color_name: 'Blanco',
    color_hex_codes: ['#ffffff'],
    color_variants: [{ hex: '#ffffff', name: 'Blanco', image: IMG }],
    image_url: IMG,
    sizes: ['S'],
    tags: ['Unisex', 'Disponible'],
  },
  {
    ...base,
    id: 'p4',
    name: 'Corazón doble corte',
    status: 'Próximamente',
    color_name: 'Celeste',
    color_hex_codes: ['#00ffff', '#ffffff', '#ffc0cb'],
    color_variants: [
      { hex: '#00ffff', name: 'Celeste', image: IMG },
      { hex: '#ffffff', name: 'Blanco', image: IMG },
      { hex: '#ffc0cb', name: 'Rosa', image: IMG },
    ],
    image_url: IMG,
    sizes: ['XS', 'S', 'M'],
    tags: ['Mujer', 'Tendencia'],
  },
];

export default function PreviewCardPage() {
  const [favs, setFavs] = useState<string[]>(['p2']);

  const toggle = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setFavs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="min-h-screen bg-canvas p-4 dark:bg-zinc-950">
      <p className="mb-3 text-xs text-ink-muted">Previsualización de tarjetas (temporal)</p>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
        {products.map((p, i) => (
          <ProductCard
            key={p.id}
            product={p}
            index={i}
            isFavorite={favs.includes(p.id)}
            onToggleFavorite={toggle}
            onClick={() => {}}
          />
        ))}
      </div>
    </div>
  );
}
