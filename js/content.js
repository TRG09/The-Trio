
import { round, score } from './score.js';

const dir = 'data';

export async function fetchList() {
    try {
        const response = await fetch(`${dir}/_list.json`);

        if (!response.ok) {
            throw new Error(
                `Could not load _list.json: HTTP ${response.status}`
            );
        }

        const paths = await response.json();

        if (!Array.isArray(paths)) {
            throw new Error('_list.json must contain a JSON array.');
        }

        return await Promise.all(
            paths.map(async (path, rank) => {
                try {
                    const response = await fetch(`${dir}/${path}.json`);

                    if (!response.ok) {
                        throw new Error(`HTTP ${response.status}`);
                    }

                    const level = await response.json();

                    return [
                        {
                            ...level,
                            path,
                            records: (level.records || []).sort(
                                (a, b) => b.percent - a.percent
                            ),
                        },
                        null,
                    ];
                } catch (error) {
                    console.error(
                        `Failed to load level #${rank + 1}: ${path}`,
                        error
                    );

                    return [null, path];
                }
            })
        );
    } catch (error) {
        console.error('Failed to load the list:', error);
        return null;
    }
}

export async function fetchEditors() {
    try {
        const response = await fetch(`${dir}/_editors.json`);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        return await response.json();
    } catch (error) {
        console.error('Failed to load editors:', error);
        return null;
    }
}

export async function fetchLeaderboard() {
    const list = await fetchList();

    if (!list) {
        return [[], []];
    }

    const scoreMap = {};
    const errors = [];

    function getUser(username) {
        return (
            Object.keys(scoreMap).find(
                user => user.toLowerCase() === username.toLowerCase()
            ) || username
        );
    }

    list.forEach(([level, error], index) => {
        if (error || !level) {
            errors.push(error);
            return;
        }

        const verifier = getUser(level.verifier);

        scoreMap[verifier] ??= {
            verified: [],
            completed: [],
            progressed: [],
        };

        scoreMap[verifier].verified.push({
            rank: index + 1,
            level: level.name,
            score: score(index + 1, 100, level.percentToQualify),
            link: level.verification,
        });

        (level.records || []).forEach(record => {
            const user = getUser(record.user);

            scoreMap[user] ??= {
                verified: [],
                completed: [],
                progressed: [],
            };

            if (record.percent === 100) {
                scoreMap[user].completed.push({
                    rank: index + 1,
                    level: level.name,
                    score: score(index + 1, 100, level.percentToQualify),
                    link: record.link,
                });
            } else {
                scoreMap[user].progressed.push({
                    rank: index + 1,
                    level: level.name,
                    percent: record.percent,
                    score: score(
                        index + 1,
                        record.percent,
                        level.percentToQualify
                    ),
                    link: record.link,
                });
            }
        });
    });

    const results = Object.entries(scoreMap).map(([user, scores]) => {
        const total = [
            ...scores.verified,
            ...scores.completed,
            ...scores.progressed,
        ].reduce((sum, item) => sum + item.score, 0);

        return {
            user,
            total: round(total),
            ...scores,
        };
    });

    results.sort((a, b) => b.total - a.total);

    return [results, errors];
}
