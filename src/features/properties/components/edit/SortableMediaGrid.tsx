import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EllipsisVerticalIcon, GripVerticalIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { es } from '@/lib/i18n/es';
import { SignedImage } from '../PropertyGallery';
import { variantUrl, type Photo } from '../../media';
import { moveTo, moveToEnd, moveToStart } from '../../media-order';

const t = es.properties.media;

type Props = {
  items: Photo[];
  /** Nombre accesible de la lista. */
  label: string;
  altFor: (position: number) => string;
  onReorder: (ids: string[]) => void;
  onDelete: (id: string) => void;
};

function SortableItem({
  photo,
  index,
  total,
  alt,
  onMove,
  onDelete,
}: {
  photo: Photo;
  index: number;
  total: number;
  alt: string;
  onMove: (to: 'start' | 'end') => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: photo.id });
  const n = index + 1;
  return (
    <li
      ref={setNodeRef}
      data-sortable-index={index}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`bg-card relative overflow-hidden rounded-lg border ${isDragging ? 'z-10 shadow-lg' : ''}`}
    >
      <SignedImage url={variantUrl(photo, 'min')} alt={alt} className="aspect-4/3 w-full" />
      <div className="flex items-center justify-between gap-1 p-1">
        <Button
          ref={setActivatorNodeRef}
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t.handle(n)}
          className="cursor-grab touch-none"
          {...attributes}
          {...listeners}
        >
          <GripVerticalIcon aria-hidden="true" />
        </Button>
        <span className="text-muted-foreground text-xs" aria-hidden="true">
          {n}/{total}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label={t.itemActions(n)}>
              <EllipsisVerticalIcon aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={index === 0} onSelect={() => onMove('start')}>
              {t.moveStart}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={index === total - 1} onSelect={() => onMove('end')}>
              {t.moveEnd}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              {t.delete}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

/** Rejilla reordenable con ratón, táctil y teclado, más un menú por foto para listas largas. */
export function SortableMediaGrid({ items, label, altFor, onReorder, onDelete }: Props) {
  const ids = items.map((item) => item.id);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const position = (id: unknown) => ids.indexOf(String(id)) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) => t_dnd.start(position(active.id)),
    onDragOver: ({ over }) => (over ? t_dnd.over(position(over.id)) : undefined),
    onDragEnd: ({ over }) => (over ? t_dnd.end(position(over.id)) : undefined),
    onDragCancel: () => t_dnd.cancel,
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onReorder(moveTo(ids, String(active.id), ids.indexOf(String(over.id))));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: t_dnd.instructions },
      }}
    >
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <ul aria-label={label} className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {items.map((photo, index) => (
            <SortableItem
              key={photo.id}
              photo={photo}
              index={index}
              total={items.length}
              alt={altFor(index + 1)}
              onMove={(to) =>
                onReorder(to === 'start' ? moveToStart(ids, photo.id) : moveToEnd(ids, photo.id))
              }
              onDelete={() => onDelete(photo.id)}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

const t_dnd = es.properties.uploads.dnd;
