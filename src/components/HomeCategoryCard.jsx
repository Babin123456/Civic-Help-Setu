import { ArrowRight, CarFront, IdCard, Layers, MapPinned, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';

const CATEGORY_ICONS = {
  identity: IdCard,
  finance: Wallet,
  transport: CarFront,
  land: MapPinned,
};

const HomeCategoryCard = ({ category }) => {
  if (!category?.id || !category?.to || !category?.title || !category?.description) return null;

  const CategoryIcon = CATEGORY_ICONS[category.id] || Layers;

  return (
    <Link
      to={category.to}
      className="card home-category-card"
      aria-label={`Browse ${category.title} services`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minWidth: 0,
        maxWidth: '100%',
        gap: '0.85rem',
        padding: '1.25rem',
        textDecoration: 'none',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
        <span
          aria-hidden="true"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flex: '0 0 2.75rem',
            width: '2.75rem',
            height: '2.75rem',
            borderRadius: '0.8rem',
            background: 'var(--accent-light, rgba(56, 189, 248, 0.12))',
            border: '1px solid var(--border-main)',
            color: 'var(--accent-main)',
          }}
        >
          <CategoryIcon size={21} strokeWidth={1.9} />
        </span>
        <div style={{ minWidth: 0 }}>
          <span
            style={{
              display: 'block',
              marginBottom: '0.15rem',
              color: 'var(--text-tertiary)',
              fontSize: '0.68rem',
              fontWeight: 750,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
            }}
          >
            {category.category || 'Service category'}
          </span>
          <h3
            style={{
              margin: 0,
              fontSize: '1.12rem',
              fontWeight: 750,
              lineHeight: 1.3,
              color: 'var(--text-primary)',
              overflowWrap: 'anywhere',
            }}
          >
            {category.title}
          </h3>
        </div>
      </div>

      <p
        style={{
          flex: 1,
          minWidth: 0,
          margin: 0,
          color: 'var(--text-secondary)',
          fontSize: '0.875rem',
          lineHeight: 1.65,
          overflowWrap: 'anywhere',
        }}
      >
        {category.description}
      </p>

      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          alignSelf: 'flex-start',
          gap: '0.55rem',
          minHeight: '2.5rem',
          color: 'var(--accent-main)',
          fontSize: '0.84rem',
          fontWeight: 750,
        }}
      >
        Browse category
        <span
          aria-hidden="true"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '2rem',
            height: '2rem',
            borderRadius: '50%',
            background: 'var(--glass-bg)',
            border: '1px solid var(--border-main)',
          }}
        >
          <ArrowRight size={16} />
        </span>
      </span>
    </Link>
  );
};

export default HomeCategoryCard;
