/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Chapters } from '@/features/chapter/services/Chapters.ts';
import type { requestManager } from '@/lib/requests/RequestManager.ts';
import type { GetChaptersReaderQuery } from '@/lib/graphql/generated/graphql.ts';
import type { IReaderSettings, RouteStateReader, ReaderStateChapters } from '@/features/reader/Reader.types.ts';
import { filterChapters, getScanlatorsByPriority } from '@/features/chapter/utils/ChapterList.util.tsx';
import type { ChapterListFilterOptions } from '@/features/chapter/Chapter.types.ts';
import { getReaderChapterFromCache } from '@/features/reader/Reader.utils.ts';
import { DirectionOffset } from '@/base/Base.types.ts';
import { getReaderChaptersStore } from '@/features/reader/stores/ReaderStore.ts';
import { STABLE_EMPTY_OBJECT } from '@/base/Base.constants.ts';

import { READER_DEFAULT_CHAPTERS_STATE } from '@/features/reader/stores/ReaderChaptersStore.ts';
import { AppRoutes } from '@/base/AppRoute.constants.ts';

export const useReaderSetChaptersState = (
    chaptersResponse: ReturnType<typeof requestManager.useGetMangaChapters<GetChaptersReaderQuery>>,
    chapterSourceOrder: number,
    mangaChapters: ReaderStateChapters['mangaChapters'],
    initialChapter: ReaderStateChapters['initialChapter'],
    chapterForDuplicatesHandling: ReaderStateChapters['chapterForDuplicatesHandling'],
    shouldSkipDupChapters: IReaderSettings['shouldSkipDupChapters'],
    shouldSkipFilteredChapters: IReaderSettings['shouldSkipFilteredChapters'],
    chapterListOptions: ChapterListFilterOptions,
) => {
    const navigate = useNavigate();
    const locationState = useLocation<RouteStateReader>().state;

    const { updateInitialChapter } = locationState ?? STABLE_EMPTY_OBJECT;
    const finalInitialChapter = updateInitialChapter ? undefined : initialChapter;

    useEffect(() => {
        const newMangaChapters = chaptersResponse.data?.chapters.nodes;
        const newCurrentChapter = newMangaChapters
            ? (newMangaChapters[newMangaChapters.length - chapterSourceOrder] ?? null)
            : undefined;
        const newInitialChapter = finalInitialChapter ?? newCurrentChapter;
        const newChapterForDuplicatesHandling = chapterForDuplicatesHandling ?? newCurrentChapter;

        const visibleChapters = (() => {
            if (!newMangaChapters || !newChapterForDuplicatesHandling) {
                return [];
            }

            const { hideDuplicateChapters } = chapterListOptions;
            // duplicates get removed separately (based on "shouldSkipDupChapters") to prevent the current chapter from getting removed
            const filteredChapters = shouldSkipFilteredChapters
                ? filterChapters(mangaChapters ?? newMangaChapters, {
                      ...chapterListOptions,
                      hideDuplicateChapters: false,
                  })
                : newMangaChapters;
            const uniqueChapters = (() => {
                if (!shouldSkipDupChapters) {
                    return filteredChapters;
                }

                if (!hideDuplicateChapters) {
                    return Chapters.removeDuplicates(newChapterForDuplicatesHandling, filteredChapters);
                }

                // in case of a scanlator priority, the chapters get selected based on the priority, except for the
                // chapters the reader state depends on (initially opened, initial (render anchor) and current chapter),
                // which are always kept, otherwise, the reader could lose its position or its rendered chapters
                const chapterIdsToKeep = new Set(
                    [newChapterForDuplicatesHandling, newInitialChapter, newCurrentChapter].map(
                        (chapter) => chapter?.id,
                    ),
                );
                const chaptersToKeep = filteredChapters.filter(({ id }) => chapterIdsToKeep.has(id));
                const chapterNumbersToKeep = new Set(
                    chaptersToKeep
                        .filter((chapter) => !Chapters.hasUnrecognizedChapterNumber(chapter))
                        .map(({ chapterNumber }) => chapterNumber),
                );

                const prioritizedChapters = Chapters.removeDuplicates(
                    undefined,
                    filteredChapters.filter(({ chapterNumber }) => !chapterNumbersToKeep.has(chapterNumber)),
                    getScanlatorsByPriority(mangaChapters ?? newMangaChapters, chapterListOptions),
                );
                const uniqueChapterIds = new Set(Chapters.getIds([...chaptersToKeep, ...prioritizedChapters]));

                return filteredChapters.filter(({ id }) => uniqueChapterIds.has(id));
            })();

            return uniqueChapters.map((chapter) => getReaderChapterFromCache(chapter.id)!);
        })();
        // multiple chapters with the same chapter number might have been kept (e.g. the initially opened and the current
        // chapter), these have to be skipped to not open another chapter with the same chapter number
        const nextChapter =
            newCurrentChapter &&
            Chapters.getNextChapter(newCurrentChapter, visibleChapters, {
                offset: DirectionOffset.NEXT,
                skipDupe: shouldSkipDupChapters,
            });
        const previousChapter =
            newCurrentChapter &&
            Chapters.getNextChapter(newCurrentChapter, visibleChapters, {
                offset: DirectionOffset.PREVIOUS,
                skipDupe: shouldSkipDupChapters,
            });

        const hasInitialChapterChanged = newInitialChapter != null && newInitialChapter.id !== finalInitialChapter?.id;

        if (hasInitialChapterChanged) {
            navigate('', {
                replace: true,
                state: { ...locationState, ...AppRoutes.reader.state({ updateInitialChapter: undefined }) },
            });
        }

        getReaderChaptersStore().setReaderStateChapters((prevState) => {
            const hasCurrentChapterChanged = newCurrentChapter?.id !== prevState.currentChapter?.id;

            return {
                ...prevState,
                mangaChapters: prevState.mangaChapters ?? newMangaChapters,
                chapters: visibleChapters,
                initialChapter: newInitialChapter,
                chapterForDuplicatesHandling: newChapterForDuplicatesHandling,
                currentChapter: newCurrentChapter,
                nextChapter,
                previousChapter,
                isCurrentChapterReady: hasCurrentChapterChanged ? false : prevState.isCurrentChapterReady,
                visibleChapters: hasInitialChapterChanged
                    ? {
                          ...READER_DEFAULT_CHAPTERS_STATE.chapters.visibleChapters,
                          lastLeadingChapterSourceOrder:
                              newInitialChapter?.sourceOrder ??
                              READER_DEFAULT_CHAPTERS_STATE.chapters.visibleChapters.lastLeadingChapterSourceOrder,
                          lastTrailingChapterSourceOrder:
                              newInitialChapter?.sourceOrder ??
                              READER_DEFAULT_CHAPTERS_STATE.chapters.visibleChapters.lastTrailingChapterSourceOrder,
                          isLeadingChapterPreloadMode: false,
                          isTrailingChapterPreloadMode: false,
                          // do not set "scrollIntoView" to "true" for the initial render
                          scrollIntoView: !!prevState.initialChapter,
                      }
                    : prevState.visibleChapters,
            };
        });
    }, [
        chaptersResponse.data?.chapters.nodes,
        chapterSourceOrder,
        shouldSkipDupChapters,
        shouldSkipFilteredChapters,
        finalInitialChapter,
        chapterListOptions,
    ]);
};
