/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useMemo, useState } from 'react';
import { bindTrigger, usePopupState } from 'material-ui-popup-state/hooks';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import DragHandle from '@mui/icons-material/DragHandle';
import LowPriorityIcon from '@mui/icons-material/LowPriority';
import type { DragEndEvent } from '@dnd-kit/core';
import { closestCenter, DndContext } from '@dnd-kit/core';
import { arrayMove, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useLingui } from '@lingui/react/macro';
import { plural } from '@lingui/core/macro';
import isEqual from 'lodash/fp/isEqual';
import { CheckboxInput } from '@/base/components/inputs/CheckboxInput.tsx';
import type { updateChapterListOptions } from '@/features/chapter/utils/ChapterList.util.tsx';
import { getScanlatorsByPriority } from '@/features/chapter/utils/ChapterList.util.tsx';
import type { ChapterListFilterOptions, ChapterScanlatorInfo } from '@/features/chapter/Chapter.types.ts';
import { Chapters } from '@/features/chapter/services/Chapters.ts';
import { DndKitUtil } from '@/lib/dnd-kit/DndKitUtil.ts';
import { DndSortableItem } from '@/lib/dnd-kit/DndSortableItem.tsx';

const ScanlatorPriorityDialog = ({
    scanlators,
    defaultScanlators,
    scanlatorToChapterCount,
    onClose,
}: {
    scanlators: string[];
    defaultScanlators: string[];
    scanlatorToChapterCount: Map<string, number>;
    onClose: (scanlators?: string[]) => void;
}) => {
    const { t } = useLingui();
    const dndSensors = DndKitUtil.useSensorsForDevice();

    const [prioritizedScanlators, setPrioritizedScanlators] = useState(scanlators);

    const onDragEnd = ({ active, over }: DragEndEvent) => {
        if (!over || active.id === over.id) {
            return;
        }

        setPrioritizedScanlators((currentScanlators) =>
            arrayMove(
                currentScanlators,
                currentScanlators.indexOf(String(active.id)),
                currentScanlators.indexOf(String(over.id)),
            ),
        );
    };

    return (
        <Dialog
            sx={{
                '.MuiDialog-paper': {
                    maxHeight: 435,
                    width: '80%',
                },
            }}
            maxWidth="xs"
            open
            onClose={() => onClose()}
        >
            <DialogTitle>{t`Scanlator priority`}</DialogTitle>
            <DialogContent dividers>
                <Typography variant="body2" color="textSecondary" sx={{ pb: 1 }}>
                    {t`Drag to prioritize`}
                </Typography>
                <DndContext sensors={dndSensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                    <SortableContext items={prioritizedScanlators} strategy={verticalListSortingStrategy}>
                        {prioritizedScanlators.map((scanlator) => (
                            <DndSortableItem key={scanlator} id={scanlator}>
                                <Stack
                                    sx={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: 2,
                                        py: 1,
                                        cursor: 'grab',
                                    }}
                                >
                                    <DragHandle />
                                    <Stack sx={{ minWidth: 0 }}>
                                        <Typography sx={{ wordBreak: 'break-word' }}>{scanlator}</Typography>
                                        <Typography variant="body2" color="textSecondary">
                                            {plural(scanlatorToChapterCount.get(scanlator) ?? 0, {
                                                one: '# chapter',
                                                other: '# chapters',
                                            })}
                                        </Typography>
                                    </Stack>
                                </Stack>
                            </DndSortableItem>
                        ))}
                    </SortableContext>
                </DndContext>
            </DialogContent>
            <DialogActions>
                <Stack
                    direction="row"
                    sx={{
                        justifyContent: 'space-between',
                        alignItems: 'end',
                        width: '100%',
                    }}
                >
                    <Button onClick={() => setPrioritizedScanlators(defaultScanlators)}>{t`Reset`}</Button>
                    <Stack direction="row">
                        <Button autoFocus onClick={() => onClose()} color="primary">
                            {t`Cancel`}
                        </Button>
                        <Button onClick={() => onClose(prioritizedScanlators)} color="primary">
                            {t`Ok`}
                        </Button>
                    </Stack>
                </Stack>
            </DialogActions>
        </Dialog>
    );
};

export const ChapterScanlatorPriorityFilter = ({
    updateOption,
    chapters,
    scanlatorPriority,
    excludedScanlators,
}: {
    updateOption: ReturnType<typeof updateChapterListOptions>;
    chapters: ChapterScanlatorInfo[];
} & Pick<ChapterListFilterOptions, 'scanlatorPriority' | 'excludedScanlators'>) => {
    const { t } = useLingui();
    const popupState = usePopupState({ variant: 'dialog', popupId: 'chapter-list-options-scanlator-priority-dialog' });

    const scanlators = useMemo(
        () => getScanlatorsByPriority(chapters, { scanlatorPriority, excludedScanlators }),
        [chapters, scanlatorPriority, excludedScanlators],
    );
    const defaultScanlators = useMemo(
        () => getScanlatorsByPriority(chapters, { scanlatorPriority: [], excludedScanlators }),
        [chapters, excludedScanlators],
    );
    const scanlatorToChapterCount = useMemo(() => Chapters.getScanlatorChapterCounts(chapters), [chapters]);

    if (scanlators.length < 2) {
        return null;
    }

    const handleClose = (prioritizedScanlators?: string[]) => {
        popupState.close();

        // keep the saved priority (e.g. the priority of excluded scanlators) in case the order was not changed
        const hasOrderChanged = !!prioritizedScanlators && !isEqual(prioritizedScanlators, scanlators);
        if (!hasOrderChanged) {
            return;
        }

        // keep the position of excluded scanlators, which are not shown in the dialog, in the current order of all
        // scanlators (the saved priority, or the default order in case no priority was saved yet)
        const prioritizedScanlatorsWithExcludedScanlators = Chapters.getScanlatorsByPriority(
            chapters,
            scanlatorPriority,
        ).reduce(
            (mergedScanlators, scanlator, index) =>
                excludedScanlators.includes(scanlator)
                    ? mergedScanlators.toSpliced(index, 0, scanlator)
                    : mergedScanlators,
            prioritizedScanlators,
        );

        // the order of all scanlators has to be compared, since excluded scanlators are not shown in the dialog
        const isDefaultPriority = isEqual(
            Chapters.getScanlatorsByPriority(chapters, prioritizedScanlatorsWithExcludedScanlators),
            Chapters.getScanlatorsByPriority(chapters),
        );
        const newScanlatorPriority = isDefaultPriority ? [] : prioritizedScanlatorsWithExcludedScanlators;

        if (isEqual(newScanlatorPriority, scanlatorPriority)) {
            return;
        }

        updateOption('scanlatorPriority', newScanlatorPriority);
    };

    return (
        <>
            <CheckboxInput
                {...bindTrigger(popupState)}
                label={t`Scanlator priority`}
                icon={<LowPriorityIcon />}
                checkedIcon={<LowPriorityIcon color="warning" />}
                checked={!!scanlatorPriority.length}
            />
            {popupState.isOpen && (
                <ScanlatorPriorityDialog
                    scanlators={scanlators}
                    defaultScanlators={defaultScanlators}
                    scanlatorToChapterCount={scanlatorToChapterCount}
                    onClose={handleClose}
                />
            )}
        </>
    );
};
