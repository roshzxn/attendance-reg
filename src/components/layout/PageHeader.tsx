import React from 'react';
import { useApp } from '../../context/AppContext';
import { Badge } from '../common/Badge';
import { cn } from '../../lib/utils';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
  actions?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  badge,
  actions,
  className,
}) => {
  const { selectedClass } = useApp();

  return (
    <div className={cn('pb-4 sm:pb-5 border-b border-slate-200/80 mb-5 sm:mb-6', className)}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
              {title}
            </h1>
            {badge && (
              <Badge variant="info" size="sm">
                {badge}
              </Badge>
            )}
            <Badge variant="purple" size="sm">
              <span>{selectedClass.id}</span>
              <span className="hidden sm:inline font-normal ml-1">
                ({selectedClass.branch})
              </span>
            </Badge>
          </div>
          {subtitle && (
            <p className="mt-1.5 text-xs sm:text-sm text-slate-500 max-w-2xl leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {actions && <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">{actions}</div>}
      </div>
    </div>
  );
};
