import { Link, useLocation } from 'react-router-dom';
import { buildCategoryBreadcrumbs } from '../../services/categoryBreadcrumbService';
import './CategoryBreadcrumbs.css';

const normalizeBreadcrumbItem = (item, index, total) => {
  const label = String(item?.label || '').trim();
  const destination = typeof item?.to === 'string' ? item.to : '';
  const isCurrent = Boolean(item?.isCurrent || (!destination && index === total - 1));

  return {
    id: item?.id || `breadcrumb-${index}`,
    label: label || `Section ${index + 1}`,
    to: destination,
    isCurrent
  };
};

const getBreadcrumbDescription = (items) => {
  if (!items.length) return 'You are on the current page.';
  return `You are here: ${items.map((item) => item.label).join(', then ')}.`;
};

export default function CategoryBreadcrumbs({
  category = 'All',
  department = 'All',
  subcategory = '',
  serviceName = '',
  searchParams = null
}) {
  const location = useLocation();
  const generatedItems = buildCategoryBreadcrumbs({
    category,
    department,
    subcategory,
    serviceName,
    searchParams
  });

  const sourceItems = generatedItems.length
    ? generatedItems
    : [
        { id: 'home', label: 'Home', to: '/', isCurrent: false },
        {
          id: 'services',
          label: 'Civic services',
          to: '/services',
          isCurrent: location.pathname.replace(/\/$/, '') === '/services'
        }
      ];

  const items = sourceItems.map((item, index) =>
    normalizeBreadcrumbItem(item, index, sourceItems.length)
  );

  if (!items.length) return null;

  const currentItem = items[items.length - 1];
  const breadcrumbLabel = items.map((item) => item.label).join(' / ');
  const description = getBreadcrumbDescription(items);
  const currentIndex = items.findIndex((item) => item.isCurrent);

  return (
    <nav
      aria-label={`Breadcrumb: ${breadcrumbLabel}`}
      aria-describedby="civic-breadcrumb-description"
      className="mb-4 max-w-full civic-breadcrumbs"
      data-route-path={location.pathname}
      data-breadcrumb-depth={items.length}
    >
      <p id="civic-breadcrumb-description" className="sr-only">
        {description}
      </p>

      <ol
        className="civic-breadcrumbs__list flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm"
        itemScope
        itemType="https://schema.org/BreadcrumbList"
      >
        {items.map((item, index) => {
          const isCurrent = item.isCurrent || index === currentIndex;
          const isLast = index === items.length - 1;

          return (
            <li
              key={item.id}
              className="civic-breadcrumbs__item flex min-w-0 max-w-full items-center gap-2"
              itemProp="itemListElement"
              itemScope
              itemType="https://schema.org/ListItem"
            >
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className="shrink-0 text-slate-400"
                >
                  ›
                </span>
              )}

              {isCurrent || !item.to || isLast ? (
                <span
                  aria-current="page"
                  className="min-w-0 break-words font-semibold text-slate-900 dark:text-slate-100"
                  itemProp="name"
                  title={`Current page: ${item.label}`}
                >
                  {item.label}
                </span>
              ) : (
                <Link
                  to={item.to}
                  className="min-w-0 break-words rounded-sm text-blue-700 underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:text-blue-300"
                  aria-label={`Go to ${item.label}`}
                  title={`Go to ${item.label}`}
                  itemProp="item"
                >
                  <span itemProp="name">{item.label}</span>
                </Link>
              )}

              <meta itemProp="position" content={String(index + 1)} />
            </li>
          );
        })}
      </ol>

      <div className="sr-only" aria-live="polite">
        Current guide: {currentItem.label}
      </div>
    </nav>
  );
}
