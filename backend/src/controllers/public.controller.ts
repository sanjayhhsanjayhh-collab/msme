import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { AppError } from '../utils/errors';
import { prisma } from '../utils/prisma';
import { contactInquirySchema } from '../validators/schemas';

export async function getPublicBusinessCategories(_req: Request, res: Response): Promise<void> {
  const categories = await prisma.businessCategory.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, description: true },
  });
  res.json({ success: true, data: categories });
}

export async function submitContactInquiry(req: Request, res: Response): Promise<void> {
  const input = contactInquirySchema.parse(req.body);
  const created = await prisma.contactInquiry.create({
    data: {
      name: input.name,
      email: input.email,
      businessName: input.businessName || null,
      subject: input.subject,
      message: input.message,
    },
  });

  res.status(201).json({
    success: true,
    data: {
      id: created.id,
      message: 'Your inquiry has been submitted and recorded. Our support team will follow up via email.',
    },
  });
}

export function downloadIndexHtml(req: Request, res: Response): void {
  const variant = req.query.variant === 'dist' ? 'dist' : 'source';
  const frontendDir = path.resolve(__dirname, '../../../frontend');
  const filePath =
    variant === 'dist'
      ? path.join(frontendDir, 'dist', 'index.html')
      : path.join(frontendDir, 'index.html');

  if (!fs.existsSync(filePath)) {
    throw new AppError(404, 'FILE_NOT_FOUND', 'Requested index.html file was not found.');
  }

  res.download(filePath, 'index.html');
}

