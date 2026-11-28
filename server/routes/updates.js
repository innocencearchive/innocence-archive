// server/routes/updates.js
// Live Recent Archive Updates feed derived from recently added/updated published records.
const express = require('express');
const { PrismaClient } = require('@prisma/client');

const router = express.Router();
const prisma = new PrismaClient();

function workTypeLabel(wt) {
  switch (wt) {
    case 'BOOK': return 'Book';
    case 'FILM': return 'Film';
    case 'DOCUMENTARY': return 'Documentary';
    case 'DOCUSERIES': return 'Docuseries';
    case 'TV_SERIES': return 'TV Series';
    case 'PODCAST_SERIES': return 'Podcast';
    default: return 'Media';
  }
}

// GET /api/updates?limit=6 — Live recent additions across Individuals, MediaWorks, Podcast Episodes, Organizations
router.get('/', async (req, res) => {
  const limitCount = req.query.limit ? parseInt(req.query.limit, 10) : 6;
  const effectiveLimit = !Number.isNaN(limitCount) && limitCount > 0 ? Math.min(limitCount, 20) : 6;

  try {
    const [recentIndividuals, recentWorks, recentEpisodes, recentOrgs] = await Promise.all([
      prisma.individual.findMany({
        where: { isPublished: true },
        orderBy: [{ verifiedAt: { sort: 'desc', nulls: 'last' } }, { updatedAt: 'desc' }],
        take: 4,
        select: { id: true, firstName: true, lastName: true, verifiedAt: true, updatedAt: true, createdAt: true },
      }),
      prisma.mediaWork.findMany({
        orderBy: { createdAt: 'desc' },
        take: 4,
        select: { id: true, title: true, workType: true, createdAt: true },
      }),
      prisma.mediaItem.findMany({
        where: { itemMediaType: 'PODCAST_EPISODE' },
        orderBy: { createdAt: 'desc' },
        take: 4,
        select: {
          id: true,
          itemTitle: true,
          createdAt: true,
          work: { select: { id: true, title: true } },
        },
      }),
      prisma.organization.findMany({
        orderBy: { createdAt: 'desc' },
        take: 3,
        select: { id: true, name: true, createdAt: true },
      }),
    ]);

    const combined = [
      ...recentIndividuals.map((ind) => ({
        id: `ind-${ind.id}`,
        text: `Profile ${ind.verifiedAt ? 'Verified' : 'Updated'}: ${ind.firstName} ${ind.lastName}`,
        date: ind.verifiedAt || ind.updatedAt || ind.createdAt,
        updateType: 'PROFILE',
        relatedId: ind.id,
        externalLink: null,
      })),
      ...recentWorks.map((w) => ({
        id: `work-${w.id}`,
        text: `${workTypeLabel(w.workType)} Added: ${w.title}`,
        date: w.createdAt,
        updateType: 'MEDIA_WORK',
        workType: w.workType,
        relatedId: w.id,
        externalLink: null,
      })),
      ...recentEpisodes.map((ep) => ({
        id: `item-${ep.id}`,
        text: `Podcast Episode Added: ${ep.work?.title ? `${ep.work.title} — ` : ''}${ep.itemTitle || `#${ep.id}`}`,
        date: ep.createdAt,
        updateType: 'MEDIA_WORK',
        workType: 'PODCAST_SERIES',
        relatedId: ep.work?.id || null,
        externalLink: null,
      })),
      ...recentOrgs.map((o) => ({
        id: `org-${o.id}`,
        text: `Organization Added: ${o.name}`,
        date: o.createdAt,
        updateType: 'ORGANIZATION',
        relatedId: o.id,
        externalLink: null,
      })),
    ];

    combined.sort((a, b) => new Date(b.date) - new Date(a.date));
    res.json(combined.slice(0, effectiveLimit));
  } catch (error) {
    console.error('Error fetching live recent updates:', error);
    res.status(500).json({ message: 'Failed to fetch updates', error: error.message });
  }
});

module.exports = router;
