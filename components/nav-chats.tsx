"use client";

import Link from "next/link";
import { History, MessageSquare } from "lucide-react";

import { ConversationRowMenu } from "@/components/conversation-row-menu";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import type { RecentConversation } from "@/lib/data";

export function NavChats({
  chats,
  currentConversationId,
}: {
  chats: RecentConversation[];
  currentConversationId?: string;
}) {
  // Nothing to show until the user has had a conversation — same as the
  // Ungrouped and Sections groups.
  if (chats.length === 0) {
    return null;
  }

  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel>Recent chats</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {chats.map((chat) => (
            <SidebarMenuItem key={chat.id}>
              <SidebarMenuButton
                render={<Link href={`/chat/${chat.id}`} />}
                isActive={currentConversationId === chat.id}
                tooltip={chat.title}
                // Room for the actions trigger, which is an absolutely
                // positioned sibling (nesting it would put a button in an <a>).
                className="pr-8"
              >
                <MessageSquare className="size-4" />
                <span>{chat.title}</span>
              </SidebarMenuButton>
              <ConversationRowMenu conversation={chat} />
            </SidebarMenuItem>
          ))}
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<Link href="/chats" />}
              tooltip="All chats"
              className="text-sidebar-foreground/70"
            >
              <History className="size-4" />
              <span>View all</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
