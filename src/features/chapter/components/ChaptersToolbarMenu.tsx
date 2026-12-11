/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import FilterList from '@mui/icons-material/FilterList';
import IconButton from '@mui/material/IconButton';
import * as React from 'react';
import PopupState, { bindMenu, bindTrigger } from 'material-ui-popup-state';
import Menu from '@mui/material/Menu';
import DownloadIcon from '@mui/icons-material/Download';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import { useMemo } from 'react';
import { useLingui } from '@lingui/react/macro';
import { CustomTooltip } from '@/base/components/CustomTooltip.tsx';
import { ChapterOptions } from '@/features/chapter/components/ChapterOptions.tsx';
import type { updateChapterListOptions } from '@/features/chapter/utils/ChapterList.util.tsx';
import { isFilterActive } from '@/features/chapter/utils/ChapterList.util.tsx';
import type {
    ChapterBookmarkInfo,
    ChapterDownloadInfo,
    ChapterIdInfo,
    ChapterListOptions,
    ChapterNumberInfo,
    ChapterReadInfo,
    ChapterScanlatorInfo,
} from '@/features/chapter/Chapter.types.ts';
import { ChaptersDownloadActionMenuItems } from '@/features/chapter/components/actions/ChaptersDownloadActionMenuItems.tsx';
import { Chapters } from '@/features/chapter/services/Chapters.ts';

type TChapter = ChapterIdInfo &
    ChapterReadInfo &
    ChapterDownloadInfo &
    ChapterBookmarkInfo &
    ChapterNumberInfo &
    ChapterScanlatorInfo;

interface IProps {
    mangaId: number;
    options: ChapterListOptions;
    updateOption: ReturnType<typeof updateChapterListOptions>;
    chapters: TChapter[];
    scanlators: string[];
    excludeScanlators: string[];
    allChapters: TChapter[];
}

export const ChaptersToolbarMenu = ({
    mangaId,
    options,
    updateOption,
    chapters,
    scanlators,
    excludeScanlators,
    allChapters,
}: IProps) => {
    const { t } = useLingui();

    const [open, setOpen] = React.useState(false);
    const isFiltered = isFilterActive(options);

    const { hideDuplicateChapters, excludedScanlators } = options;
    const chaptersToMarkAsRead = useMemo(() => {
        if (!hideDuplicateChapters) {
            return Chapters.getNonRead(chapters);
        }

        // hidden duplicates should get marked as read as well
        const chaptersOfIncludedScanlators = allChapters.filter(
            ({ scanlator }) => !scanlator || !excludedScanlators.includes(scanlator),
        );

        return Chapters.getNonRead(Chapters.addDuplicates(chapters, chaptersOfIncludedScanlators));
    }, [chapters, allChapters, hideDuplicateChapters, excludedScanlators]);
    const areAllChaptersRead = !chaptersToMarkAsRead.length;
    const areAllChaptersDownloaded = useMemo(() => chapters.every(Chapters.isDownloaded), [chapters]);

    return (
        <>
            <CustomTooltip title={t`Mark all as read`} disabled={areAllChaptersRead}>
                <IconButton
                    disabled={areAllChaptersRead}
                    onClick={() =>
                        Chapters.markAsRead(chaptersToMarkAsRead, {
                            wasManuallyMarkedAsRead: true,
                            trackProgressMangaId: mangaId,
                        })
                    }
                    color="inherit"
                >
                    <DoneAllIcon />
                </IconButton>
            </CustomTooltip>
            <PopupState variant="popover" popupId="chapterlist-download-button">
                {(popupState) => (
                    <>
                        <CustomTooltip title={t`Download`} disabled={areAllChaptersRead}>
                            <IconButton
                                disabled={areAllChaptersDownloaded}
                                {...bindTrigger(popupState)}
                                color="inherit"
                            >
                                <DownloadIcon />
                            </IconButton>
                        </CustomTooltip>
                        {popupState.isOpen && (
                            <Menu {...bindMenu(popupState)}>
                                <ChaptersDownloadActionMenuItems mangaIds={[mangaId]} closeMenu={popupState.close} />
                            </Menu>
                        )}
                    </>
                )}
            </PopupState>
            <CustomTooltip title={t`Filter and sort`}>
                <IconButton onClick={() => setOpen(true)} color="inherit">
                    <FilterList color={isFiltered ? 'warning' : undefined} />
                </IconButton>
            </CustomTooltip>
            <ChapterOptions
                open={open}
                onClose={() => setOpen(false)}
                options={options}
                updateOption={updateOption}
                scanlators={scanlators}
                excludedScanlators={excludeScanlators}
                chapters={allChapters}
            />
        </>
    );
};
